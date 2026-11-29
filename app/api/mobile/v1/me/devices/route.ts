import { z } from 'zod';
import { noContent, studentRouteWith } from '@/lib/mobile/route';
import { registerDevice } from '@/lib/mobile/session';

// MOB-08 (approved by Swagat on 29 Nov 2026): this phone receives the student's notifications until it signs out.
const Input = z.object({
  pushToken: z.string().regex(/^Expo(nent)?PushToken\[[^\]]{1,180}\]$/, 'Not an Expo push token.'),
  platform: z.enum(['ios', 'android']),
});

export const POST = studentRouteWith(Input, async ({ token }, input) => {
  await registerDevice(token, input);
  return noContent();
});
