import { z } from 'zod';
import { runCode } from '@/app/(attempt)/courses/[offeringId]/assessments/[aid]/attempt/actions';
import { getSettings } from '@/lib/data/settings';
import { studentRouteWith, unwrap } from '@/lib/mobile/route';
import { objectId } from '@/lib/schemas/common';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): the web's "Run sample tests" (its cooldown and limits).
const Input = z.object({ itemId: objectId, language: z.string().min(1).max(40), source: z.string().max(65_536) });

export const POST = studentRouteWith(Input, async (_session, input, { submissionId = '' }) => {
  const result = unwrap(await runCode({ submissionId, ...input }));
  const { runCooldownSec } = await getSettings('codeRunner');
  return Response.json({ ...result, nextRunAt: new Date(Date.now() + runCooldownSec * 1000) });
});
