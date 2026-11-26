import { z } from 'zod';
import { createUpload } from '@/app/(app)/actions';
import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { studentRouteWith, unwrap } from '@/lib/mobile/route';
import { Submission } from '@/lib/models/submission';
import { objectId } from '@/lib/schemas/common';

// M16b (MOB-04, approved by Swagat on 26 Nov 2026): the web's createUpload (its rules, sizes and limits). The app names
// the attempt; for an answer file the web's rule is keyed by the attempt's assessment.
const Input = z.object({
  purpose: z.enum(['submission', 'proctor-snapshot']),
  contextId: objectId,
  fileName: z.string().trim().min(1).max(240),
  contentType: z.string().trim().min(1).max(120),
  size: z.number().int().positive().max(2_000_000_000),
});

export const POST = studentRouteWith(Input, async ({ viewer }, input) => {
  let contextId = input.contextId;
  if (input.purpose === 'submission') {
    await db();
    const attempt = await Submission.findOne(
      { _id: input.contextId, studentId: viewer.id },
      { assessmentId: 1 },
    ).lean();
    if (!attempt) throw new AppError('NOT_FOUND', 'Attempt not found.');
    contextId = String(attempt.assessmentId);
  }
  const { key, url } = unwrap(await createUpload({ ...input, contextId }));
  return Response.json({
    key,
    url,
    method: 'PUT',
    headers: { 'Content-Type': input.contentType },
    expiresAt: new Date(Date.now() + 5 * 60_000),
  });
});
