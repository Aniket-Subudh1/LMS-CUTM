import { getContent, getMyProgress } from '@/lib/data/content';
import { studentRoute } from '@/lib/mobile/route';
import { noProgress, progressOf } from '@/lib/mobile/shapes';

// M16b (MOB-04, approved by Swagat on 26 Nov 2026): the Lessons tab; a student's read already holds published lessons
// only, with their own progress.
export const GET = studentRoute(async (_session, _request, { offeringId }) => {
  const [content, progress] = await Promise.all([getContent(offeringId), getMyProgress(offeringId)]);
  return Response.json({
    category: content.category,
    modules: content.modules.map((m) => ({
      id: m.id,
      title: m.title,
      summary: m.summary,
      lessons: m.lessons.map((l) => ({
        id: l.id,
        kind: l.kind,
        title: l.title,
        durationSec: l.durationSec,
        thumbKey: l.thumb,
        notes: l.notes,
        progressPct: l.progressPct,
        completed: l.completed,
      })),
    })),
    progress: progress ? progressOf(progress) : noProgress,
  });
});
