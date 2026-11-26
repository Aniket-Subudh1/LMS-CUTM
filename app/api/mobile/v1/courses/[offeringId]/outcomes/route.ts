import { getOfferingCourse } from '@/lib/data/courses';
import { AppError } from '@/lib/errors';
import { studentRoute } from '@/lib/mobile/route';

// M16b (MOB-04, approved by Swagat on 26 Nov 2026): the course outcomes and their PO/PSO mapping. A non-credit course
// has none (01 §6), as the web hides the tab.
export const GET = studentRoute(async (_session, _request, { offeringId }) => {
  const course = await getOfferingCourse(offeringId);
  if (course.mode !== 'credit') throw new AppError('NOT_FOUND', 'This course has no outcomes.');
  const mapping = Object.entries(course.cells).flatMap(([cell, level]) => {
    const [coId, outcome] = cell.split(':');
    return coId && outcome && (level === 1 || level === 2 || level === 3) ? [{ coId, outcome, level }] : [];
  });
  return Response.json({
    cos: course.cos.map(({ id, code, statement, bloomLevels }) => ({ id, code, statement, bloomLevels })),
    mapping,
  });
});
