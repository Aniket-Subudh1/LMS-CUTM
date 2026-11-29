// MOB-08 (approved by Swagat on 29 Nov 2026): a phone registers with POST /me/devices, every notify() reaches the
// phones still signed in, and signing out stops it.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as signIn } from '@/app/api/mobile/v1/auth/sign-in/route';
import { POST as signOut } from '@/app/api/mobile/v1/auth/sign-out/route';
import { POST as registerDevice } from '@/app/api/mobile/v1/me/devices/route';
import { POST as signOutEverywhere } from '@/app/api/mobile/v1/me/sign-out-everywhere/route';
import { hashPassword } from '@/lib/auth/password';
import { notify } from '@/lib/data/notify';
import { db } from '@/lib/db';
import { env } from '@/lib/env';
import { Device } from '@/lib/models/device';
import { User } from '@/lib/models/user';
import { mailQueue, redis } from '@/lib/queue';
import { startMailWorker } from '@/worker/jobs/mail';
import { switchBrowser } from '../next-request';

type Messages = { to: string; title: string; data: { href: string; kind: string } }[];
const { sendPush } = vi.hoisted(() => ({
  sendPush: vi.fn<(messages: Messages) => Promise<{ gone: string[] }>>(async () => ({ gone: [] })),
}));
vi.mock('@/lib/integrations/push', () => ({ PUSH_BATCH: 100, sendPush }));
vi.mock('@/lib/integrations/mail', () => ({ sendMail: vi.fn() }));

const PASSWORD = 'correct-horse-1';
let counter = 0;
let worker: ReturnType<typeof startMailWorker>;

async function student() {
  const i = ++counter;
  const user = await User.create({
    name: `Push ${i}`,
    email: `push${i}@cutm.test`,
    roles: ['student'],
    status: 'active',
    passwordHash: await hashPassword(PASSWORD),
  });
  return { id: String(user._id), email: user.email };
}

function post(body?: unknown, token?: string): Request {
  return new Request('http://localhost/api/mobile/v1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function tokenFor(email: string): Promise<string> {
  const res = await signIn(post({ email, password: PASSWORD }));
  expect(res.status).toBe(200);
  const { token } = (await res.json()) as { token: string };
  return token;
}

const pushToken = () => `ExponentPushToken[phone-${++counter}]`;

async function phone(email: string) {
  const session = await tokenFor(email);
  const token = pushToken();
  expect((await registerDevice(post({ pushToken: token, platform: 'android' }, session))).status).toBe(204);
  return { session, token };
}

const sentTo = () => sendPush.mock.calls.flatMap(([messages]) => messages.map((m) => m.to));

beforeAll(async () => {
  await db();
  await Promise.all([User.createCollection(), Device.createCollection()]);
  worker = startMailWorker(env().REDIS_URL);
});

beforeEach(() => {
  sendPush.mockClear();
  switchBrowser(new Map(), `203.0.113.${++counter % 250}`);
});

afterAll(async () => {
  await Promise.all([worker.close(), mailQueue().close()]);
  await redis().quit();
});

describe('POST /me/devices', () => {
  it('needs a signed-in student and an Expo push token', async () => {
    const { email } = await student();
    const session = await tokenFor(email);
    expect((await registerDevice(post({ pushToken: pushToken(), platform: 'android' }))).status).toBe(401);
    const bad = await registerDevice(post({ pushToken: 'fcm-raw-token', platform: 'android' }, session));
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({
      code: 'VALIDATION',
      fieldErrors: { pushToken: 'Not an Expo push token.' },
    });
  });

  it('moves a phone to whoever signs in on it last', async () => {
    const [first, second] = [await student(), await student()];
    const token = pushToken();
    await registerDevice(post({ pushToken: token, platform: 'android' }, await tokenFor(first.email)));
    await registerDevice(post({ pushToken: token, platform: 'android' }, await tokenFor(second.email)));
    const rows = await Device.find({ token }).lean();
    expect(rows.map((r) => String(r.userId))).toEqual([second.id]);
  });
});

describe('notify', () => {
  it('reaches every phone still signed in, with the notice’s page', async () => {
    const asha = await student();
    const [a, b] = [await phone(asha.email), await phone(asha.email)];
    await notify([asha.id], { kind: 'results.published', title: 'Results are out', href: '/results' });
    await vi.waitFor(() => expect(sentTo().sort()).toEqual([a.token, b.token].sort()));
    expect(sendPush.mock.calls[0]?.[0][0]).toMatchObject({
      title: 'Results are out',
      data: { href: '/results', kind: 'results.published' },
    });
  });

  it('stops at a phone that signed out, and at every phone after "Sign out everywhere"', async () => {
    const asha = await student();
    const [a, b, c] = [await phone(asha.email), await phone(asha.email), await phone(asha.email)];
    expect((await signOut(post(undefined, a.session))).status).toBe(204);
    expect(await Device.exists({ token: a.token })).toBeNull();

    await notify([asha.id], { kind: 'live.started', title: 'Class started', href: '/courses' });
    await vi.waitFor(() => expect(sentTo().sort()).toEqual([b.token, c.token].sort()));

    sendPush.mockClear();
    expect((await signOutEverywhere(post(undefined, b.session))).status).toBe(204);
    const other = await student();
    const d = await phone(other.email);
    await notify([asha.id, other.id], { kind: 'live.started', title: 'Class started', href: '/courses' });
    await vi.waitFor(() => expect(sentTo()).toEqual([d.token]));
  });

  it('forgets a token the push service says no longer reaches a phone', async () => {
    const asha = await student();
    const a = await phone(asha.email);
    sendPush.mockResolvedValueOnce({ gone: [a.token] });
    await notify([asha.id], { kind: 'task.assigned', title: 'New task', href: '/courses' });
    await vi.waitFor(async () => expect(await Device.exists({ token: a.token })).toBeNull());
  });
});
