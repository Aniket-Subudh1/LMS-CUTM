import { z } from 'zod';
import { setPasswordWithToken } from '@/lib/auth/sign-in';
import { AppError } from '@/lib/errors';
import { noContent, publicRoute } from '@/lib/mobile/route';
import { Password } from '@/lib/schemas/auth';

// M16 (MOB-02, approved by Swagat on 26 Nov 2026): a reset or invitation link opened in the app. The app signs in
// afterwards with the new password.
const Input = z.object({ token: z.string().min(1).max(2000), password: Password });

export const POST = publicRoute(Input, async ({ token, password }) => {
  if (!(await setPasswordWithToken(token, password))) {
    throw new AppError('NOT_FOUND', 'This link has expired or was already used.');
  }
  return noContent();
});
