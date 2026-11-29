import 'server-only';
import { sealData, unsealData } from 'iron-session';
import { z } from 'zod';
import { loadViewer, type Viewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { env } from '@/lib/env';
import { log } from '@/lib/log';
import { Batch } from '@/lib/models/batch';
import { Device } from '@/lib/models/device';
import { Program } from '@/lib/models/program';
import { User } from '@/lib/models/user';
import { redis } from '@/lib/queue';

// M16 (MOB-01, approved by Swagat on 26 Nov 2026): the student mobile app's session. A sealed bearer token instead of
// the browser's cookie; it lives 12 h like the cookie and passes the same check (`loadViewer`: active account, current
// sessionVersion), so "Sign out everywhere" and a password change end it too. Signing out one device puts its `jti` on
// a Redis deny list until the token would have expired.
const TTL_SEC = 60 * 60 * 12;

const TokenData = z.object({
  purpose: z.literal('mobile'),
  uid: z.string(),
  sv: z.number().int(),
  jti: z.string(),
  exp: z.number().int(),
});
export type MobileToken = z.infer<typeof TokenData>;

const revokedKey = (jti: string) => `mobile-revoked:${jti}`;

export type Me = {
  id: string;
  name: string;
  email: string;
  rollNo: string | null;
  program: string | null;
  batch: string | null;
  section: string | null;
  github: { login: string } | null;
};

export type MobileSession = { token: string; expiresAt: string; user: Me };

export async function getMe(userId: string): Promise<Me> {
  await db();
  const user = await User.findById(userId, {
    name: 1,
    email: 1,
    rollNo: 1,
    programId: 1,
    batchId: 1,
    section: 1,
    'github.login': 1,
  }).lean();
  if (!user) throw new Error(`signed-in user ${userId} not found`);
  const [program, batch] = await Promise.all([
    user.programId ? Program.findById(user.programId, { code: 1, name: 1 }).lean() : null,
    user.batchId ? Batch.findById(user.batchId, { name: 1 }).lean() : null,
  ]);
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    rollNo: user.rollNo ?? null,
    program: program ? `${program.code} · ${program.name}` : null,
    batch: batch?.name ?? null,
    section: user.section ?? null,
    github: user.github ? { login: user.github.login } : null,
  };
}

export async function startMobileSession(user: { id: string; sessionVersion: number }): Promise<MobileSession> {
  const exp = Date.now() + TTL_SEC * 1000;
  const data: MobileToken = { purpose: 'mobile', uid: user.id, sv: user.sessionVersion, jti: crypto.randomUUID(), exp };
  const token = await sealData(data, { password: env().SESSION_PASSWORD, ttl: TTL_SEC });
  return { token, expiresAt: new Date(exp).toISOString(), user: await getMe(user.id) };
}

// The signed-in student behind `Authorization: Bearer <token>`, or null. Only students hold a mobile token, and an
// account that has lost the role since is refused like a signed-out one.
export async function readMobileToken(header: string): Promise<{ viewer: Viewer; token: MobileToken } | null> {
  const sealed = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!sealed) return null;
  const parsed = TokenData.safeParse(
    await unsealData(sealed, {
      password: env().SESSION_PASSWORD,
      ttl: TTL_SEC,
      onUnsealError: (reason, error) => {
        if (reason !== 'expired') log.warn('mobile token rejected', { reason, error });
      },
    }),
  );
  if (!parsed.success || parsed.data.exp <= Date.now()) return null;
  const token = parsed.data;
  if (await redis().exists(revokedKey(token.jti))) return null;
  const viewer = await loadViewer(token.uid, token.sv);
  if (!viewer?.roles.includes('student')) return null;
  return { viewer, token };
}

export async function revokeMobileToken(token: MobileToken): Promise<void> {
  const leftMs = token.exp - Date.now();
  if (leftMs > 0) await redis().set(revokedKey(token.jti), '1', 'PX', leftMs);
  // MOB-08: a signed-out phone gets no more notifications.
  await Device.deleteMany({ jti: token.jti });
}

// MOB-08: this phone's push token, for this session. The app sends it on every start while signed in, so a phone that
// changes hands, signs in again or gets a new token is brought up to date; the row ends with the session.
export async function registerDevice(
  token: MobileToken,
  device: { pushToken: string; platform: 'ios' | 'android' },
): Promise<void> {
  await Device.updateOne(
    { token: device.pushToken },
    {
      $set: {
        userId: token.uid,
        platform: device.platform,
        jti: token.jti,
        sv: token.sv,
        expiresAt: new Date(token.exp),
      },
    },
    { upsert: true },
  );
}
