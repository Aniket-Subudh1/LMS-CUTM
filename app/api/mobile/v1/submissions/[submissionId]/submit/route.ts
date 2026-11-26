import { submitAttempt } from '@/app/(attempt)/courses/[offeringId]/assessments/[aid]/attempt/actions';
import { AppError } from '@/lib/errors';
import { ownAttempt } from '@/lib/mobile/attempt';
import { redirectOf, studentRoute } from '@/lib/mobile/route';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): the web's submitAttempt, which sends a browser back to the lobby.
export const POST = studentRoute(async ({ viewer }, _request, { submissionId = '' }) => {
  const before = await ownAttempt(submissionId, viewer.id);
  if (before.status !== 'in_progress') throw new AppError('CLOSED', 'This attempt was already handed in.');
  await redirectOf(() => submitAttempt({ submissionId }));
  const after = await ownAttempt(submissionId, viewer.id);
  return Response.json({ submittedAt: after.submittedAt ?? new Date() });
});
