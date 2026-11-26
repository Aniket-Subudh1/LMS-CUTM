import { getSession } from '@/lib/data/live';
import { studentRoute } from '@/lib/mobile/route';
import { recordingOf, sessionRowOf } from '@/lib/mobile/shapes';

// M16c (MOB-05, approved by Swagat on 26 Nov 2026): a class's page. Joining asks POST /live/:sessionId/join.
export const GET = studentRoute(async (_session, _request, { offeringId, sessionId }) => {
  const s = await getSession(offeringId, sessionId);
  return Response.json({
    offeringTitle: s.offeringTitle,
    session: sessionRowOf(s.session),
    canStartAt: s.canStartAt,
    canJoin: s.join !== null,
    removed: s.removed,
    recordings: s.recordings.map(recordingOf),
    mine: s.mine,
    thresholdPct: s.thresholdPct,
  });
});
