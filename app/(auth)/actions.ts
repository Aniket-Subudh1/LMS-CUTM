'use server';

import { redirect } from 'next/navigation';
import { publicAction } from '@/lib/action';
import { signIn, signOut } from '@/lib/auth/session';
import { passwordSignIn, requestResetLink, setPasswordWithToken } from '@/lib/auth/sign-in';
import { AppError } from '@/lib/errors';
import { LoginInput, ResetInput, ResetRequestInput } from '@/lib/schemas/auth';

const EXPIRED = 'This link has expired or was already used.';

export const login = publicAction(LoginInput, async ({ email, password, next }) => {
  await passwordSignIn(email, password);
  redirect(next ?? '/home');
});

export async function logout(): Promise<void> {
  await signOut();
  redirect('/login');
}

export const requestPasswordReset = publicAction(ResetRequestInput, async ({ email }) => {
  if (!(await requestResetLink(email))) throw new AppError('NOT_FOUND', 'This email does not exist in the database.');
});

export const resetPassword = publicAction(ResetInput, async ({ token, password }) => {
  const user = await setPasswordWithToken(token, password);
  if (!user) throw new AppError('VALIDATION', EXPIRED);
  await signIn(user);
  redirect('/home');
});
