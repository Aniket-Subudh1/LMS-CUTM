import { z } from 'zod';
import { startAttempt } from '@/app/(attempt)/courses/[offeringId]/assessments/[aid]/attempt/actions';
import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { redirectOf, studentRouteWith } from '@/lib/mobile/route';
import { Submission } from '@/lib/models/submission';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): the web's startAttempt (window, attempts, paper, extra time), which
// sends a browser to the runner; the app gets the running attempt's id.
export const POST = studentRouteWith(
  z.object({ agree: z.literal(true) }),
  async ({ viewer }, _input, { assessmentId = '' }) => {
    await redirectOf(() => startAttempt({ assessmentId, agree: 'true' }));
    await db();
    const running = await Submission.findOne(
      { assessmentId, studentId: viewer.id, status: 'in_progress' },
      { _id: 1 },
    ).lean();
    if (!running) throw new AppError('CLOSED', 'The attempt could not start. Open the assessment again.');
    return Response.json({ submissionId: String(running._id) });
  },
);
