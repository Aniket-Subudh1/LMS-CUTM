import { z } from 'zod';
import { getMeetingLink } from '@/lib/data/meetings';
import { publicRoute } from '@/lib/mobile/route';
import { sessionRowOf } from '@/lib/mobile/shapes';

// M16c (MOB-05, approved by Swagat on 26 Nov 2026): a personal meeting link, signed out (the web's /m/<token> page).
export const GET = publicRoute(z.object({}), async (_input, { token }) => {
  const link = await getMeetingLink(token ?? '');
  return Response.json({
    sessionId: link.sessionId,
    session: sessionRowOf(link.session),
    hosts: link.hosts,
    person: link.person,
    asksPasscode: link.asksPasscode,
    removed: link.removed,
  });
});
