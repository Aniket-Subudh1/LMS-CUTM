import { getPlanView } from '@/lib/data/workspace';
import { AppError } from '@/lib/errors';
import { studentRoute } from '@/lib/mobile/route';
import { dayOf } from '@/lib/mobile/shapes';

// M16b (MOB-04, approved by Swagat on 26 Nov 2026): the published course plan; 404 until there is one.
export const GET = studentRoute(async (_session, _request, { offeringId }) => {
  const { plan } = await getPlanView(offeringId);
  if (!plan?.publishedAt) throw new AppError('NOT_FOUND', 'The course plan is not published yet.');
  return Response.json({
    title: plan.title,
    doc: plan.doc,
    version: plan.version,
    publishedAt: plan.publishedAt,
    calendar: plan.calendar.map((row) => ({
      id: row.id,
      date: dayOf(row.date),
      topic: row.topic,
      kind: row.kind,
      coIds: row.coIds,
      past: row.past,
    })),
    cos: plan.cos,
  });
});
