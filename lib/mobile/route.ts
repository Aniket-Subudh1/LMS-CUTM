import 'server-only';
import { unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import type { Viewer } from '@/lib/auth/session';
import { fromMobileApi } from '@/lib/action';
import { AppError, type ActionResult, type ErrorCode } from '@/lib/errors';
import { log } from '@/lib/log';
import { readMobileToken, type MobileToken } from '@/lib/mobile/session';
import { objectId } from '@/lib/schemas/common';

// M16 (MOB-01, approved by Swagat on 26 Nov 2026): every route under app/api/mobile/v1 is built with these, so the
// student app gets one error shape (`{ code, message, fieldErrors? }`, the app's docs/05-API-CONTRACT.md §1).

// The app's contract has no CONFLICT; it reads 409 as CLOSED.
const STATUS: Record<ErrorCode, { status: number; code: string }> = {
  VALIDATION: { status: 400, code: 'VALIDATION' },
  UNAUTHENTICATED: { status: 401, code: 'UNAUTHENTICATED' },
  FORBIDDEN: { status: 403, code: 'FORBIDDEN' },
  NOT_FOUND: { status: 404, code: 'NOT_FOUND' },
  CONFLICT: { status: 409, code: 'CLOSED' },
  CLOSED: { status: 409, code: 'CLOSED' },
  LOCKED: { status: 423, code: 'LOCKED' },
  RATE_LIMITED: { status: 429, code: 'RATE_LIMITED' },
  INTEGRATION: { status: 502, code: 'INTEGRATION' },
  INTERNAL: { status: 500, code: 'INTERNAL' },
};

function failure(error: AppError): Response {
  const { status, code } = STATUS[error.code];
  const fieldErrors = Object.fromEntries(
    Object.entries(error.fieldErrors ?? {}).flatMap(([field, messages]) =>
      messages?.[0] ? [[field, messages[0]]] : [],
    ),
  );
  const headers = error.retryAfterSec ? { 'Retry-After': String(error.retryAfterSec) } : undefined;
  return Response.json(
    { code, message: error.message, ...(Object.keys(fieldErrors).length > 0 && { fieldErrors }) },
    { status, headers },
  );
}

const NOT_FOUND = 'Not found.';

// The target of a redirect() thrown below, or null for anything else.
export function redirectTarget(error: unknown): string | null {
  const digest = typeof error === 'object' && error !== null && 'digest' in error ? String(error.digest) : '';
  return digest.startsWith('NEXT_REDIRECT;') ? (digest.split(';')[2] ?? '') : null;
}

async function settle(work: () => Promise<Response>): Promise<Response> {
  try {
    // Student actions called from here skip refresh() (lib/action.ts refreshPage).
    return await fromMobileApi.run(true, work);
  } catch (error) {
    // The DAL's page answers: notFound() and requireViewer()'s redirects (to sign-in, or away from what is not
    // the student's). Absent data is a 404, never a 403 (the app's contract §1).
    const digest = typeof error === 'object' && error !== null && 'digest' in error ? String(error.digest) : '';
    if (digest.startsWith('NEXT_HTTP_ERROR_FALLBACK;404')) return failure(new AppError('NOT_FOUND', NOT_FOUND));
    const target = redirectTarget(error);
    if (target !== null) {
      return failure(
        target.startsWith('/login')
          ? new AppError('UNAUTHENTICATED', 'Please sign in again.')
          : new AppError('NOT_FOUND', NOT_FOUND),
      );
    }
    // Next's own signals (a prerender stopping at request data) are not failures.
    unstable_rethrow(error);
    if (error instanceof AppError) return failure(error);
    const errorId = crypto.randomUUID();
    log.error('mobile api failed', { errorId, error });
    return failure(new AppError('INTERNAL', `Something went wrong. Reference: ${errorId}`));
  }
}

async function parse<S extends z.ZodType>(schema: S, raw: unknown): Promise<z.infer<S>> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const { fieldErrors, formErrors } = z.flattenError(parsed.error);
    throw new AppError('VALIDATION', formErrors[0] ?? 'Please correct the highlighted fields.', fieldErrors);
  }
  return parsed.data;
}

const body = (request: Request) => request.json().catch(() => undefined);

// A route's context, as Next passes it. Ids in the path that are not ids are a 404.
type Context = { params: Promise<Record<string, string | string[] | undefined>> };
export type Params = Record<string, string>;

async function paramsOf(context: Context | undefined): Promise<Params> {
  const raw = (await context?.params) ?? {};
  const out: Params = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== 'string') throw new AppError('NOT_FOUND', NOT_FOUND);
    if (/Id$/.test(key) && !objectId.safeParse(value).success) throw new AppError('NOT_FOUND', NOT_FOUND);
    out[key] = value;
  }
  return out;
}

// `?page=…` and friends; a bad value is a 400 like a bad body.
export function query<S extends z.ZodType>(request: Request, schema: S): Promise<z.infer<S>> {
  return parse(schema, Object.fromEntries(new URL(request.url).searchParams));
}

// An action's result as the route's answer: its data, or its failure as the app's error shape.
export function unwrap<T>(result: ActionResult<T>): T {
  if (!result.ok) throw new AppError(result.code, result.message, result.fieldErrors);
  return result.data;
}

// For the web actions that end in redirect() (start an attempt, hand it in, open a test link): runs one, and answers
// where it would have sent the browser, or null when it did not redirect.
export async function redirectOf<T>(work: () => Promise<ActionResult<T>>): Promise<string | null> {
  try {
    unwrap(await work());
    return null;
  } catch (error) {
    const target = redirectTarget(error);
    if (target === null) throw error;
    return target;
  }
}

type Session = { viewer: Viewer; token: MobileToken };

async function requireStudent(request: Request): Promise<Session> {
  const session = await readMobileToken(request.headers.get('authorization') ?? '');
  if (!session) throw new AppError('UNAUTHENTICATED', 'Please sign in again.');
  return session;
}

// Before sign-in: sign-in, forgot and reset password, a meeting's personal link.
export function publicRoute<S extends z.ZodType>(
  input: S,
  run: (input: z.infer<S>, params: Params, request: Request) => Promise<Response>,
) {
  return (request: Request, context?: Context) =>
    settle(async () => {
      const params = await paramsOf(context);
      return run(await parse(input, request.method === 'GET' ? {} : await body(request)), params, request);
    });
}

// Everything else needs a student's bearer token.
export function studentRoute(run: (session: Session, request: Request, params: Params) => Promise<Response>) {
  return (request: Request, context?: Context) =>
    settle(async () => {
      const session = await requireStudent(request);
      return run(session, request, await paramsOf(context));
    });
}

// The same, for a route that takes a JSON body.
export function studentRouteWith<S extends z.ZodType>(
  input: S,
  run: (session: Session, input: z.infer<S>, params: Params) => Promise<Response>,
) {
  return (request: Request, context?: Context) =>
    settle(async () => {
      const session = await requireStudent(request);
      const params = await paramsOf(context);
      return run(session, await parse(input, await body(request)), params);
    });
}

export const noContent = () => new Response(null, { status: 204 });
