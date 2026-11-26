import { z } from 'zod';
import { listSessions } from '@/lib/data/live';
import { query, studentRoute } from '@/lib/mobile/route';
import { sessionRowOf } from '@/lib/mobile/shapes';

// M16c (MOB-05, approved by Swagat on 26 Nov 2026): the course's Live tab.
const Query = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  upcomingPage: z.coerce.number().int().min(1).max(10_000).default(1),
});

export const GET = studentRoute(async (_session, request, { offeringId }) => {
  const { page, upcomingPage } = await query(request, Query);
  const list = await listSessions(offeringId, page, upcomingPage);
  return Response.json({
    live: list.live.map(sessionRowOf),
    upcoming: list.upcoming.map(sessionRowOf),
    upcomingTotal: list.upcomingTotal,
    past: list.past.map((row) => ({ ...sessionRowOf(row), mine: row.mine, recorded: row.recorded > 0 })),
    total: list.total,
    mine: list.mine ?? { attended: 0, held: 0, pct: null },
    thresholdPct: list.thresholdPct,
  });
});
