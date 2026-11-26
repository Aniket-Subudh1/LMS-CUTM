import { z } from 'zod';
import { listMeetings, type MeetingRow } from '@/lib/data/meetings';
import { query, studentRoute } from '@/lib/mobile/route';
import { sessionRowOf } from '@/lib/mobile/shapes';

// M16c (MOB-05, approved by Swagat on 26 Nov 2026): the meetings a student was invited to.
const Query = z.object({
  upcomingPage: z.coerce.number().int().min(1).max(10_000).default(1),
  pastPage: z.coerce.number().int().min(1).max(10_000).default(1),
});
const rowOf = (row: MeetingRow) => ({ ...sessionRowOf(row), hosts: row.hosts, people: row.people });

export const GET = studentRoute(async (_session, request) => {
  const { upcomingPage, pastPage } = await query(request, Query);
  const list = await listMeetings(upcomingPage, pastPage);
  return Response.json({
    upcoming: list.upcoming.map(rowOf),
    upcomingTotal: list.upcomingTotal,
    past: list.past.map(rowOf),
    pastTotal: list.pastTotal,
  });
});
