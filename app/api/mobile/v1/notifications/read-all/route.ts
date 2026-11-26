import { markAllRead } from '@/app/(app)/notifications/actions';
import { noContent, studentRoute, unwrap } from '@/lib/mobile/route';

// M16e (MOB-07, approved by Swagat on 26 Nov 2026): the web's own "Mark all read".
export const POST = studentRoute(async () => {
  unwrap(await markAllRead({}));
  return noContent();
});
