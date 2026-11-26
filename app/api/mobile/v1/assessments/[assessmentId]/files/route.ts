import { z } from 'zod';
import { requestTestFile } from '@/app/(app)/courses/[offeringId]/assessments/actions';
import { getAssessmentPage } from '@/lib/data/assessments';
import { AppError } from '@/lib/errors';
import { studentRoute, studentRouteWith, unwrap } from '@/lib/mobile/route';
import { fileStateOf } from '@/lib/mobile/shapes';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): the scorecard and certificate (TP-12), the web's own request.
async function files(assessmentId: string) {
  const p = await getAssessmentPage(assessmentId);
  if (p.view !== 'student' || !p.result) throw new AppError('NOT_FOUND', 'The result is not out yet.');
  const { scorecard, certificate } = p.result.files;
  return { scorecard: fileStateOf(scorecard), certificate: certificate && fileStateOf(certificate) };
}

export const GET = studentRoute(async (_session, _request, { assessmentId = '' }) =>
  Response.json(await files(assessmentId)),
);

export const POST = studentRouteWith(
  z.object({ kind: z.enum(['scorecard', 'certificate']) }),
  async (_session, { kind }, { assessmentId = '' }) => {
    unwrap(await requestTestFile({ assessmentId, kind }));
    const state = (await files(assessmentId))[kind];
    if (!state) throw new AppError('NOT_FOUND', 'This result does not earn a certificate.');
    return Response.json(state);
  },
);
