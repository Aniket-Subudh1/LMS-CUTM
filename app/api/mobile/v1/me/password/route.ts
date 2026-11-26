import { z } from 'zod';
import { changeOwnPassword } from '@/lib/data/users';
import { studentRouteWith } from '@/lib/mobile/route';
import { startMobileSession } from '@/lib/mobile/session';
import { Password } from '@/lib/schemas/auth';

// M16 (MOB-01, approved by Swagat on 26 Nov 2026): as on the Profile page, every other session ends (web and app);
// this device gets a fresh token.
const Input = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.').max(128),
  newPassword: Password,
});

export const POST = studentRouteWith(Input, async ({ viewer }, { currentPassword, newPassword }) => {
  const sessionVersion = await changeOwnPassword(viewer, currentPassword, newPassword);
  return Response.json(await startMobileSession({ id: viewer.id, sessionVersion }));
});
