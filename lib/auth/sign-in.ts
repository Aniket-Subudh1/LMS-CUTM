import 'server-only';
import { writeAudit } from '@/lib/audit';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { signIn } from '@/lib/auth/session';
import { queueResetLink, readToken } from '@/lib/auth/tokens';
import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { User } from '@/lib/models/user';
import { clientIp, limit } from '@/lib/rate-limit';
import type { Role } from '@/lib/schemas/common';

const MINUTE = 60_000;

// Checking an email and password, for the sign-in page, a test link's page (M04b) and the mobile app (M16, MOB-01).
// Failures are limited per address and per email, whichever of them asks; a success gives its slot back. A candidate
// has no password, so this never accepts one.
export async function checkPassword(
  email: string,
  password: string,
): Promise<{ id: string; sessionVersion: number; roles: Role[] }> {
  const attempts = [
    await limit('login-ip', await clientIp(), 30, 15 * MINUTE),
    await limit('login', email, 5, 15 * MINUTE),
  ];
  await db();
  const user = await User.findOne({ email, status: 'active' }, { passwordHash: 1, sessionVersion: 1, roles: 1 }).lean();
  if (!user?.passwordHash || !(await verifyPassword(user.passwordHash, password))) {
    throw new AppError('UNAUTHENTICATED', 'Email or password is incorrect.');
  }
  await Promise.all(attempts.map((a) => a.refund()));
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
  return { id: String(user._id), sessionVersion: user.sessionVersion, roles: user.roles };
}

export async function passwordSignIn(email: string, password: string): Promise<void> {
  await signIn(await checkPassword(email, password));
}

// "Forgot password" from the sign-in page and from the mobile app (M16, MOB-02), with the limits of 09 §4. Returns
// whether an account got a link: the page says so, the app does not.
export async function requestResetLink(email: string): Promise<boolean> {
  await limit('reset-ip', await clientIp(), 20, 60 * MINUTE);
  await limit('reset', email, 3, 60 * MINUTE);
  await db();
  const user = await User.findOne(
    { email, status: { $in: ['active', 'invited'] } },
    { name: 1, email: 1, sessionVersion: 1 },
  ).lean();
  if (!user) return false;
  await queueResetLink({
    id: String(user._id),
    name: user.name,
    email: user.email,
    sessionVersion: user.sessionVersion,
  });
  return true;
}

// Sets a password from a reset or invitation link (the page and, M16 MOB-02, the mobile app) and activates an invited
// account. Null when the link has expired or was used.
export async function setPasswordWithToken(
  token: string,
  password: string,
): Promise<{ id: string; sessionVersion: number } | null> {
  const data = await readToken(token, ['reset', 'invite']);
  if (!data) return null;
  await db();
  const pending = { _id: data.uid, sessionVersion: data.sv, status: { $in: ['active', 'invited'] as const } };
  const user = await User.findOne(pending, { email: 1, status: 1 }).lean();
  if (!user) return null;
  if (password.toLowerCase() === user.email)
    throw new AppError('VALIDATION', 'Your password must not be your email address.');
  // Conditional on the token's sessionVersion, so a link works once even when two requests race.
  const updated = await User.findOneAndUpdate(
    pending,
    { $set: { passwordHash: await hashPassword(password), status: 'active' }, $inc: { sessionVersion: 1 } },
    { projection: { sessionVersion: 1 }, returnDocument: 'after' },
  ).lean();
  if (!updated) return null;
  await writeAudit({
    actorId: data.uid,
    action: 'user.password_changed',
    entity: 'user',
    entityId: data.uid,
    before: { status: user.status },
    after: { status: 'active' },
  });
  return { id: data.uid, sessionVersion: updated.sessionVersion };
}
