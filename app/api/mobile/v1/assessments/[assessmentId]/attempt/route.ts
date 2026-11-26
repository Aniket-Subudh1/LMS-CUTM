import { getAttemptForStudent } from '@/lib/data/assessments';
import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { studentRoute } from '@/lib/mobile/route';
import { Assessment } from '@/lib/models/assessment';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): the runner's attempt, the web's own read (never a key).
export const GET = studentRoute(async (_session, _request, { assessmentId = '' }) => {
  const attempt = await getAttemptForStudent(assessmentId);
  if (!attempt) throw new AppError('NOT_FOUND', 'No attempt is running.');
  await db();
  const doc = await Assessment.findById(assessmentId, { offeringId: 1 }).lean();
  return Response.json({
    ...attempt,
    offeringId: doc?.offeringId ? String(doc.offeringId) : null,
    serverNow: new Date(),
  });
});
