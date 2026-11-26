import { getAssessmentPage } from '@/lib/data/assessments';
import { AppError } from '@/lib/errors';
import { studentRoute } from '@/lib/mobile/route';
import { fileStateOf } from '@/lib/mobile/shapes';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): the student's own result, once the web would show it.
export const GET = studentRoute(async (_session, _request, { assessmentId = '' }) => {
  const p = await getAssessmentPage(assessmentId);
  if (p.view !== 'student' || !p.result) throw new AppError('NOT_FOUND', 'The result is not out yet.');
  const { files, ...result } = p.result;
  return Response.json({
    ...result,
    certificateCode: 'certificateCode' in result ? result.certificateCode : null,
    files: {
      scorecard: fileStateOf(files.scorecard),
      certificate: files.certificate && fileStateOf(files.certificate),
    },
  });
});
