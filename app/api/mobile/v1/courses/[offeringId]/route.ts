import { getWorkspace } from '@/lib/data/workspace';
import { studentRoute } from '@/lib/mobile/route';

// M16b (MOB-04, approved by Swagat on 26 Nov 2026): the course header, and the tabs the web shows a student
// (app/(app)/courses/[offeringId]/layout.tsx).
export const GET = studentRoute(async (_session, _request, { offeringId }) => {
  const w = await getWorkspace(offeringId);
  const ugc = w.category === 'ugc';
  const tabs = [
    'overview',
    'content',
    'plan',
    'live',
    'syllabus',
    ...(ugc ? ['outcomes'] : []),
    'assessments',
    ...(ugc && (w.credits.theory > 0 || w.credits.practice > 0) ? ['records'] : []),
    ...(ugc ? ['marks'] : []),
    ...(ugc && w.credits.project > 0 ? ['projects'] : []),
  ];
  return Response.json({
    id: w.id,
    title: w.title,
    code: w.code,
    courseTitle: w.courseTitle,
    section: w.section,
    termName: w.termName,
    status: w.status,
    category: w.category,
    credits: w.credits,
    coverKey: w.coverKey,
    faculty: w.faculty.map(({ id, name, email }) => ({ id, name, email })),
    assistants: w.assistants,
    stats: { modules: w.stats.modules, lessons: w.stats.lessons, videoSec: w.stats.videoSec },
    tabs,
  });
});
