import 'server-only';
import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { Submission } from '@/lib/models/submission';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): the attempt behind a /submissions/:submissionId route, the
// student's own or a 404 (the web's actions check it again).
export async function ownAttempt(submissionId: string, studentId: string) {
  await db();
  const attempt = await Submission.findOne(
    { _id: submissionId, studentId },
    { assessmentId: 1, status: 1, submittedAt: 1 },
  ).lean();
  if (!attempt) throw new AppError('NOT_FOUND', 'Attempt not found.');
  return attempt;
}
