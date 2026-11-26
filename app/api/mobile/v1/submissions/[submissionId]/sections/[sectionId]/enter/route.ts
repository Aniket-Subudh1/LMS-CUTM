import { enterSection } from '@/app/(attempt)/courses/[offeringId]/assessments/[aid]/attempt/actions';
import { getAttemptForStudent } from '@/lib/data/assessments';
import { ownAttempt } from '@/lib/mobile/attempt';
import { studentRoute, unwrap } from '@/lib/mobile/route';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): the web's enterSection; the answer is when that section closes.
export const POST = studentRoute(async ({ viewer }, _request, { submissionId = '', sectionId = '' }) => {
  const attempt = await ownAttempt(submissionId, viewer.id);
  unwrap(await enterSection({ submissionId, sectionId }));
  const running = await getAttemptForStudent(String(attempt.assessmentId));
  const section = running?.sections.find((s) => s.id === sectionId);
  return Response.json({ closesAt: section?.closesAt ?? null });
});
