import { revokeOwnSessions } from '@/lib/data/users';
import { noContent, studentRoute } from '@/lib/mobile/route';

// M16 (MOB-01, approved by Swagat on 26 Nov 2026): as on the Profile page, this ends every session, web and app,
// this device's included.
export const POST = studentRoute(async ({ viewer }) => {
  await revokeOwnSessions(viewer);
  return noContent();
});
