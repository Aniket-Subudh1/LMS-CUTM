import { getLinkLanding } from '@/lib/data/test-links';
import { studentRoute } from '@/lib/mobile/route';

// M16e (MOB-07, approved by Swagat on 26 Nov 2026): a test's share link, as its landing page shows it.
export const GET = studentRoute(async (_session, _request, { token = '' }) => {
  const landing = await getLinkLanding(token, undefined);
  const state = landing.state !== 'open' ? 'closed' : landing.test.opensAt.getTime() > Date.now() ? 'upcoming' : 'open';
  return Response.json({
    state,
    test: landing.test,
    entered: landing.entered ? (landing.entered.split('/').pop() ?? null) : null,
  });
});
