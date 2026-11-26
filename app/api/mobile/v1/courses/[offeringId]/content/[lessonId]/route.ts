import { getContent, getLesson } from '@/lib/data/content';
import { studentRoute } from '@/lib/mobile/route';

// M16b (MOB-04, approved by Swagat on 26 Nov 2026): one lesson, with the previous and next lessons in the web's order.
export const GET = studentRoute(async (_session, _request, { offeringId, lessonId }) => {
  const [lesson, content] = await Promise.all([getLesson(offeringId, lessonId), getContent(offeringId)]);
  const order = content.modules.flatMap((m) => m.lessons);
  const at = order.findIndex((l) => l.id === lesson.id);
  const near = (i: number) => (order[i] ? { id: order[i].id, title: order[i].title } : null);
  // A-241: the web player starts at 0; the app resumes about where the watched share of an unfinished video ends.
  const resumeSec =
    lesson.kind === 'video' && !lesson.completedAt && lesson.durationSec
      ? Math.floor((lesson.durationSec * lesson.progressPct) / 100)
      : 0;
  return Response.json({
    id: lesson.id,
    moduleId: lesson.moduleId,
    kind: lesson.kind,
    title: lesson.title,
    description: lesson.description,
    file: lesson.fileKey ? { key: lesson.fileKey, fileName: lesson.fileName ?? 'file', size: lesson.size ?? 0 } : null,
    lowKey: lesson.lowKey,
    durationSec: lesson.durationSec,
    url: lesson.url,
    posterKey: lesson.thumbKey ?? lesson.frameKey,
    notes: lesson.notes.map(({ key, fileName, size }) => ({ key, fileName, size })),
    progressPct: lesson.progressPct,
    completedAt: lesson.completedAt,
    resumeSec,
    prev: at > 0 ? near(at - 1) : null,
    next: at >= 0 ? near(at + 1) : null,
  });
});
