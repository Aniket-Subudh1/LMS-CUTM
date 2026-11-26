import { listProjects } from '@/lib/data/projects';
import { studentRoute } from '@/lib/mobile/route';
import { dayOf } from '@/lib/mobile/shapes';

// M16e (MOB-07, approved by Swagat on 26 Nov 2026): the class's project mode and the student's own team.
export const GET = studentRoute(async (_session, _request, { offeringId = '' }) => {
  const view = await listProjects(offeringId);
  const row = view.rows[0];
  return Response.json({
    mode: view.mode,
    mine: row
      ? {
          ...row,
          members: row.members.map(({ id, name, rollNo }) => ({ id, name, detail: rollNo })),
          startsOn: dayOf(row.startsOn),
          dueOn: dayOf(row.dueOn),
          review: row.review ? { ...row.review, heldOn: dayOf(row.review.heldOn) } : null,
        }
      : null,
  });
});
