// M16a (MOB-01, MOB-02, MOB-03; approved by Swagat on 26 Nov 2026): the mobile app's sign-in and account routes.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as forgotPassword } from '@/app/api/mobile/v1/auth/forgot-password/route';
import { POST as resetPassword } from '@/app/api/mobile/v1/auth/reset-password/route';
import { POST as signIn } from '@/app/api/mobile/v1/auth/sign-in/route';
import { POST as signOut } from '@/app/api/mobile/v1/auth/sign-out/route';
import { DELETE as unlinkGithub } from '@/app/api/mobile/v1/me/github/route';
import { POST as linkGithub } from '@/app/api/mobile/v1/me/github/link/route';
import { POST as changePassword } from '@/app/api/mobile/v1/me/password/route';
import { GET as me } from '@/app/api/mobile/v1/me/route';
import { POST as signOutEverywhere } from '@/app/api/mobile/v1/me/sign-out-everywhere/route';
import { GET as githubCallback } from '@/app/api/auth/github/callback/route';
import { hashPassword } from '@/lib/auth/password';
import { getViewer, signIn as webSignIn } from '@/lib/auth/session';
import { passwordLink } from '@/lib/auth/tokens';
import { db } from '@/lib/db';
import { AuditLog } from '@/lib/models/audit-log';
import { Batch } from '@/lib/models/batch';
import { Program } from '@/lib/models/program';
import { User } from '@/lib/models/user';
import { mailQueue, redis } from '@/lib/queue';
import { newId } from '../factories';
import { browser, switchBrowser } from '../next-request';

const github = vi.hoisted(() => ({
  configured: true,
  exchangeOAuthCode: vi.fn(async () => ({ id: 4242, login: 'asha-codes' })),
}));
vi.mock('@/lib/integrations/github', () => ({
  githubConfigured: () => github.configured,
  oauthAuthorizeUrl: (state: string) => `https://github.test/authorize?state=${encodeURIComponent(state)}`,
  exchangeOAuthCode: github.exchangeOAuthCode,
}));

const PASSWORD = 'correct-horse-1';
let counter = 0;

async function makeAccount(over: Record<string, unknown> = {}) {
  const i = ++counter;
  const user = await User.create({
    name: `Asha ${i}`,
    email: `mobile${i}@cutm.test`,
    roles: ['student'],
    status: 'active',
    passwordHash: await hashPassword(PASSWORD),
    ...over,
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

const get = (token?: string) =>
  new Request('http://localhost/api/mobile/v1', { headers: token ? { authorization: `Bearer ${token}` } : {} });

async function tokenFor(email: string, password = PASSWORD): Promise<string> {
  const res = await signIn(post({ email, password }));
  expect(res.status).toBe(200);
  const { token } = (await res.json()) as { token: string };
  return token;
}

beforeAll(async () => {
  await db();
  await Promise.all([User.createCollection(), AuditLog.createCollection()]);
});

beforeEach(async () => {
  switchBrowser(new Map(), `198.51.100.${++counter}`);
});

afterAll(async () => {
  await mailQueue().close();
  await redis().quit();
});

describe('sign-in', () => {
  it('gives a student a token, its expiry and their profile', async () => {
    const program = await Program.create({
      code: 'BTCSE',
      name: 'B.Tech CSE',
      departmentId: newId(),
      durationSemesters: 8,
    });
    const batch = await Batch.create({ programId: program._id, name: '2024–28', startYear: 2024, sections: ['A'] });
    const { id, email } = await makeAccount({
      rollNo: '240101',
      programId: program._id,
      batchId: batch._id,
      section: 'A',
    });
    const res = await signIn(post({ email: ` ${email.toUpperCase()} `, password: PASSWORD }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      token: expect.any(String),
      user: {
        id,
        email,
        rollNo: '240101',
        program: 'BTCSE · B.Tech CSE',
        batch: '2024–28',
        section: 'A',
        github: null,
      },
    });
    const left = Date.parse(body.expiresAt) - Date.now();
    expect(left).toBeGreaterThan(11.9 * 3600_000);
    expect(left).toBeLessThanOrEqual(12 * 3600_000);
    expect(browser.cookies.has('lms_session')).toBe(false);
    expect((await User.findById(id).lean())?.lastLoginAt).toBeInstanceOf(Date);
  });

  it('gives one answer for a wrong password, an unknown email and a disabled account', async () => {
    const { email } = await makeAccount();
    const disabled = await makeAccount({ status: 'disabled' });
    const incorrect = { code: 'UNAUTHENTICATED', message: 'Email or password is incorrect.' };
    for (const body of [
      { email, password: 'wrong-horse-1' },
      { email: 'nobody@cutm.test', password: PASSWORD },
      { email: disabled.email, password: PASSWORD },
    ]) {
      const res = await signIn(post(body));
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual(incorrect);
    }
  });

  it('sends staff to the web LMS', async () => {
    const { email } = await makeAccount({ roles: ['faculty'] });
    const res = await signIn(post({ email, password: PASSWORD }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ code: 'FORBIDDEN', message: 'Use the web LMS.' });
  });

  it('answers a bad body with the field that is wrong', async () => {
    const res = await signIn(post({ email: 'not-an-email', password: '' }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      code: 'VALIDATION',
      fieldErrors: { email: 'Enter a valid email address.', password: 'Enter your password.' },
    });
    expect((await signIn(post())).status).toBe(400);
  });

  it('shares the page limit of 5 failures per email and says when to retry', async () => {
    const { email } = await makeAccount();
    for (let i = 0; i < 5; i++) expect((await signIn(post({ email, password: 'wrong-horse-1' }))).status).toBe(401);
    const res = await signIn(post({ email, password: PASSWORD }));
    expect(res.status).toBe(429);
    expect((await res.json()).code).toBe('RATE_LIMITED');
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
  });
});

describe('the bearer token', () => {
  it('opens /me and nothing without it', async () => {
    const { id, email } = await makeAccount();
    const token = await tokenFor(email);
    const res = await me(get(token));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id, email });
    // A changed character inside the seal (iron-session ignores what follows its `~` version mark).
    const middle = Math.floor(token.length / 2);
    const tampered = `${token.slice(0, middle)}${token[middle] === 'A' ? 'B' : 'A'}${token.slice(middle + 1)}`;
    for (const request of [get(), get('not-a-token'), get(tampered)]) {
      const denied = await me(request);
      expect(denied.status).toBe(401);
      expect(await denied.json()).toEqual({ code: 'UNAUTHENTICATED', message: 'Please sign in again.' });
    }
  });

  it('is refused once the account is no longer an active student', async () => {
    const { id, email } = await makeAccount();
    const token = await tokenFor(email);
    await User.updateOne({ _id: id }, { $set: { roles: ['faculty'] } });
    expect((await me(get(token))).status).toBe(401);
    await User.updateOne({ _id: id }, { $set: { roles: ['student'], status: 'disabled' } });
    expect((await me(get(token))).status).toBe(401);
  });

  it('cannot be a reset link, and a reset link cannot be a token', async () => {
    const { id, email } = await makeAccount();
    const token = await tokenFor(email);
    expect((await resetPassword(post({ token, password: 'another-horse-2' }))).status).toBe(404);
    const link = await passwordLink({ uid: id, sv: 1, purpose: 'reset' });
    expect((await me(get(new URL(link).searchParams.get('token') ?? ''))).status).toBe(401);
  });

  it('sign-out ends this device only', async () => {
    const { email } = await makeAccount();
    const phone = await tokenFor(email);
    const tablet = await tokenFor(email);
    expect((await signOut(post(undefined, phone))).status).toBe(204);
    expect((await me(get(phone))).status).toBe(401);
    expect((await me(get(tablet))).status).toBe(200);
  });

  it('sign-out-everywhere ends every token and the web session too', async () => {
    const { id, email } = await makeAccount();
    const phone = await tokenFor(email);
    const tablet = await tokenFor(email);
    await webSignIn({ id, sessionVersion: 1 });
    expect(await getViewer()).not.toBeNull();
    expect((await signOutEverywhere(post(undefined, phone))).status).toBe(204);
    expect((await me(get(phone))).status).toBe(401);
    expect((await me(get(tablet))).status).toBe(401);
    expect(await AuditLog.exists({ entityId: id, action: 'user.sessions_revoked' })).not.toBeNull();
  });
});

describe('changing the password', () => {
  it('needs the current password and a valid new one', async () => {
    const { email } = await makeAccount();
    const token = await tokenFor(email);
    const wrong = await changePassword(post({ currentPassword: 'wrong-horse-1', newPassword: 'new-horse-22' }, token));
    expect(wrong.status).toBe(400);
    expect(await wrong.json()).toEqual({ code: 'VALIDATION', message: 'Your current password is incorrect.' });
    const short = await changePassword(post({ currentPassword: PASSWORD, newPassword: 'short' }, token));
    expect(short.status).toBe(400);
    expect((await short.json()).fieldErrors).toEqual({ newPassword: 'Use at least 10 characters.' });
  });

  it('gives this device a fresh token and ends the others', async () => {
    const { email } = await makeAccount();
    const phone = await tokenFor(email);
    const tablet = await tokenFor(email);
    const res = await changePassword(post({ currentPassword: PASSWORD, newPassword: 'new-horse-22' }, phone));
    expect(res.status).toBe(200);
    const { token, user } = (await res.json()) as { token: string; user: { email: string } };
    expect(user.email).toBe(email);
    expect((await me(get(token))).status).toBe(200);
    expect((await me(get(phone))).status).toBe(401);
    expect((await me(get(tablet))).status).toBe(401);
    expect((await signIn(post({ email, password: 'new-horse-22' }))).status).toBe(200);
  });
});

describe('forgot and reset password', () => {
  async function queuedLinkFor(to: string): Promise<string | undefined> {
    const jobs = await mailQueue().getJobs(['waiting', 'delayed', 'prioritized']);
    const data = jobs.map((j) => j.data).find((d) => 'to' in d && d.to === to);
    return data && 'text' in data ? data.text.match(/http\S+/)?.[0] : undefined;
  }

  it('answers 204 whether or not the email has an account', async () => {
    const { email } = await makeAccount();
    expect((await forgotPassword(post({ email }))).status).toBe(204);
    expect(await queuedLinkFor(email)).toMatch(/\/reset-password\?token=/);
    expect((await forgotPassword(post({ email: 'nobody@cutm.test' }))).status).toBe(204);
    expect(await queuedLinkFor('nobody@cutm.test')).toBeUndefined();
  });

  it('sets the password once from a link, and activates an invitation', async () => {
    const invited = await User.create({ name: 'New', email: 'invited.mobile@cutm.test', roles: ['student'] });
    const link = await passwordLink({ uid: String(invited._id), sv: 1, purpose: 'invite' });
    const token = new URL(link).searchParams.get('token') ?? '';
    const weak = await resetPassword(post({ token, password: 'short' }));
    expect(weak.status).toBe(400);
    expect((await weak.json()).fieldErrors).toEqual({ password: 'Use at least 10 characters.' });
    expect((await resetPassword(post({ token, password: 'fresh-horse-3' }))).status).toBe(204);
    expect((await User.findById(invited._id).lean())?.status).toBe('active');
    expect((await signIn(post({ email: 'invited.mobile@cutm.test', password: 'fresh-horse-3' }))).status).toBe(200);
    const again = await resetPassword(post({ token, password: 'other-horse-4' }));
    expect(again.status).toBe(404);
    expect(await again.json()).toEqual({ code: 'NOT_FOUND', message: 'This link has expired or was already used.' });
  });
});

describe('GitHub', () => {
  it('links from the app through the callback without a browser session', async () => {
    const { id, email } = await makeAccount();
    const token = await tokenFor(email);
    const res = await linkGithub(post(undefined, token));
    expect(res.status).toBe(200);
    const state = new URL((await res.json()).url).searchParams.get('state') ?? '';
    switchBrowser(new Map());
    const back = await githubCallback(
      new Request(`http://localhost/api/auth/github/callback?code=abc&state=${encodeURIComponent(state)}`),
    );
    expect(back.headers.get('location')).toBe('http://localhost:3000/profile?github=linked');
    expect(await (await me(get(token))).json()).toMatchObject({ github: { login: 'asha-codes' } });
    expect(await AuditLog.exists({ entityId: id, action: 'user.github_linked' })).not.toBeNull();

    expect(
      (
        await unlinkGithub(
          new Request('http://localhost', { method: 'DELETE', headers: { authorization: `Bearer ${token}` } }),
        )
      ).status,
    ).toBe(204);
    expect(await (await me(get(token))).json()).toMatchObject({ github: null });
  });

  it('still asks a browser link for its session', async () => {
    const { id } = await makeAccount();
    const { createToken } = await import('@/lib/auth/tokens');
    const state = await createToken({ uid: id, sv: 1, purpose: 'github' });
    const back = await githubCallback(
      new Request(`http://localhost/api/auth/github/callback?code=abc&state=${encodeURIComponent(state)}`),
    );
    expect(back.headers.get('location')).toBe('http://localhost:3000/login');
  });

  it('says when GitHub is not set up', async () => {
    const { email } = await makeAccount();
    const token = await tokenFor(email);
    github.configured = false;
    const res = await linkGithub(post(undefined, token));
    github.configured = true;
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ code: 'CLOSED', message: 'GitHub is not set up yet. Ask an administrator.' });
  });
});
