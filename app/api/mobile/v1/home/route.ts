import { listDueSoon } from '@/lib/data/assessments';
import { listContinueLearning } from '@/lib/data/content';
import { listTodaysLiveSessions } from '@/lib/data/live';
import { unreadCount } from '@/lib/data/notifications';
import { getHomeSummary } from '@/lib/data/workspace';
import { studentRoute } from '@/lib/mobile/route';

// M16b (MOB-04, approved by Swagat on 26 Nov 2026): the student's Home, from the same reads as the web's Home.
export const GET = studentRoute(async () => {
  const [summary, continueLearning, today, dueSoon, unread] = await Promise.all([
    getHomeSummary(),
    listContinueLearning(),
    listTodaysLiveSessions(),
    listDueSoon(),
    unreadCount(),
  ]);
  return Response.json({
    summary: summary.student ?? { courses: 0, attended: 0, held: 0, completed: 0, published: 0 },
    continueLearning: continueLearning.slice(0, 5),
    todaysLive: today,
    dueSoon,
    unread,
  });
});
