import { noContent, studentRoute } from '@/lib/mobile/route';
import { revokeMobileToken } from '@/lib/mobile/session';

// M16 (MOB-01): ends this device's token only.
export const POST = studentRoute(async ({ token }) => {
  await revokeMobileToken(token);
  return noContent();
});
