import { getMyProgress } from '@/lib/data/content';
import { getOfferingCourse } from '@/lib/data/courses';
import { getNextUp } from '@/lib/data/workspace';
import { studentRoute } from '@/lib/mobile/route';
import { dayOf, noProgress, progressOf } from '@/lib/mobile/shapes';

// M16b (MOB-04, approved by Swagat on 26 Nov 2026): the Overview tab.
export const GET = studentRoute(async (_session, _request, { offeringId }) => {
  const [progress, nextUp, course] = await Promise.all([
    getMyProgress(offeringId),
    getNextUp(offeringId),
    getOfferingCourse(offeringId),
  ]);
  return Response.json({
    progress: progress ? progressOf(progress) : noProgress,
    nextUp: {
      live: nextUp.live,
      session: nextUp.session ? { ...nextUp.session, date: dayOf(nextUp.session.date) } : null,
    },
    objectives: course.objectives,
  });
});
