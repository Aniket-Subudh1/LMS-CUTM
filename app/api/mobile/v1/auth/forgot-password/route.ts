import { z } from 'zod';
import { requestResetLink } from '@/lib/auth/sign-in';
import { noContent, publicRoute } from '@/lib/mobile/route';
import { Email } from '@/lib/schemas/auth';

// M16 (MOB-02, approved by Swagat on 26 Nov 2026): the same email and limits as the page, but always 204, so the app
// never says whether an address has an account.
export const POST = publicRoute(z.object({ email: Email }), async ({ email }) => {
  await requestResetLink(email);
  return noContent();
});
