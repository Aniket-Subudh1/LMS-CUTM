import { z } from 'zod';
import { checkPassword } from '@/lib/auth/sign-in';
import { AppError } from '@/lib/errors';
import { publicRoute } from '@/lib/mobile/route';
import { startMobileSession } from '@/lib/mobile/session';
import { Email } from '@/lib/schemas/auth';

// M16 (MOB-01, approved by Swagat on 26 Nov 2026): the student app signs in here. Same check, same limits and same
// failure message as the sign-in page; staff, guests and admins keep using the web LMS.
const Input = z.object({ email: Email, password: z.string().min(1, 'Enter your password.').max(128) });

export const POST = publicRoute(Input, async ({ email, password }) => {
  const user = await checkPassword(email, password);
  if (!user.roles.includes('student')) throw new AppError('FORBIDDEN', 'Use the web LMS.');
  return Response.json(await startMobileSession(user));
});
