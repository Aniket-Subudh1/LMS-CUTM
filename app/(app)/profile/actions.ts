'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { action } from '@/lib/action';
import { signIn, signOut } from '@/lib/auth/session';
import { createToken } from '@/lib/auth/tokens';
import { changeOwnPassword, revokeOwnSessions, unlinkOwnGithub } from '@/lib/data/users';
import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { githubConfigured, oauthAuthorizeUrl } from '@/lib/integrations/github';
import { User } from '@/lib/models/user';
import { ChangePasswordInput } from '@/lib/schemas/auth';
import { ROLES } from '@/lib/schemas/common';

export const changePassword = action(
  { input: ChangePasswordInput, roles: ROLES },
  async ({ current, password }, viewer) => {
    const sessionVersion = await changeOwnPassword(viewer, current, password);
    // The bump signs out every other browser; re-sign this one with the new version.
    await signIn({ id: viewer.id, sessionVersion });
  },
);

export const signOutEverywhere = action({ input: z.object({}), roles: ROLES }, async (_input, viewer) => {
  await revokeOwnSessions(viewer);
  await signOut();
  redirect('/login');
});

// M07 T4: link a GitHub account, so a student's commits count as theirs. A 10-minute sealed state names this browser's
// user; GitHub asks them to confirm and sends them to /api/auth/github/callback.
export const startGithubLink = action({ input: z.object({}), roles: ROLES }, async (_input, viewer) => {
  if (!githubConfigured()) throw new AppError('CONFLICT', 'GitHub is not set up yet. Ask an administrator.');
  await db();
  const user = await User.findById(viewer.id, { sessionVersion: 1 }).lean();
  if (!user) throw new AppError('NOT_FOUND', 'Your account no longer exists.');
  redirect(oauthAuthorizeUrl(await createToken({ uid: viewer.id, sv: user.sessionVersion, purpose: 'github' })));
});

export const unlinkGithub = action({ input: z.object({}), roles: ROLES }, async (_input, viewer) => {
  await unlinkOwnGithub(viewer);
  refresh();
});
