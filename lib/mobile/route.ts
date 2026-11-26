import 'server-only';
import { unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import type { Viewer } from '@/lib/auth/session';
import { AppError, type ErrorCode } from '@/lib/errors';
import { log } from '@/lib/log';
import { readMobileSession, type MobileToken } from '@/lib/mobile/session';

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

async function settle(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    // Next's own signals (a prerender stopping at request data, notFound()) are not failures.
    unstable_rethrow(error);
    if (error instanceof AppError) return failure(error);
    const errorId = crypto.randomUUID();
    log.error('mobile api failed', { errorId, error });
    return failure(new AppError('INTERNAL', `Something went wrong. Reference: ${errorId}`));
  }
}

async function parse<S extends z.ZodType>(schema: S, request: Request): Promise<z.infer<S>> {
  const parsed = schema.safeParse(await request.json().catch(() => undefined));
  if (!parsed.success) {
    const { fieldErrors, formErrors } = z.flattenError(parsed.error);
    throw new AppError('VALIDATION', formErrors[0] ?? 'Please correct the highlighted fields.', fieldErrors);
  }
  return parsed.data;
}

// Before sign-in: sign-in, forgot and reset password.
export function publicRoute<S extends z.ZodType>(input: S, run: (input: z.infer<S>) => Promise<Response>) {
  return (request: Request) => settle(async () => run(await parse(input, request)));
}

type StudentSession = { viewer: Viewer; token: MobileToken };

async function requireStudent(request: Request): Promise<StudentSession> {
  const session = await readMobileSession(request);
  if (!session) throw new AppError('UNAUTHENTICATED', 'Please sign in again.');
  return session;
}

// Everything else needs a student's bearer token.
export function studentRoute(run: (session: StudentSession, request: Request) => Promise<Response>) {
  return (request: Request) => settle(async () => run(await requireStudent(request), request));
}

// The same, for a route that takes a JSON body.
export function studentRouteWith<S extends z.ZodType>(
  input: S,
  run: (session: StudentSession, input: z.infer<S>) => Promise<Response>,
) {
  return (request: Request) =>
    settle(async () => {
      const session = await requireStudent(request);
      return run(session, await parse(input, request));
    });
}

export const noContent = () => new Response(null, { status: 204 });
