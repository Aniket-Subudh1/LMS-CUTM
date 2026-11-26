import { getOfferingCourse } from '@/lib/data/courses';
import { studentRoute } from '@/lib/mobile/route';

// M16b (MOB-04, approved by Swagat on 26 Nov 2026): the Syllabus tab. The PDF is named as the web names its download.
export const GET = studentRoute(async (_session, _request, { offeringId }) => {
  const course = await getOfferingCourse(offeringId);
  return Response.json({
    objectives: course.objectives,
    modules: course.modules.map(({ title, hours, topics, practicals }) => ({ title, hours, topics, practicals })),
    projects: course.projects,
    textbooks: course.textbooks,
    references: course.references,
    sessionPlan: course.sessionPlan,
    file: course.syllabusFileKey
      ? { key: course.syllabusFileKey, fileName: `${course.code} syllabus.pdf`, size: 0 }
      : null,
  });
});
