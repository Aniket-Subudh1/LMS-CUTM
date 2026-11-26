import { z } from 'zod';
import { saveAnswer } from '@/app/(attempt)/courses/[offeringId]/assessments/[aid]/attempt/actions';
import { studentRouteWith, unwrap } from '@/lib/mobile/route';
import { Answer } from '@/lib/schemas/assessment';
import { RichTextDoc } from '@/lib/schemas/common';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): the web's saveAnswer (checks, section rules, 60 a minute).
const AppText = z.object({ type: z.literal('text'), text: RichTextDoc.nullable() });
const Input = z.object({ answer: z.union([AppText, Answer]), spentSec: z.number().int().min(0).max(600).default(0) });

// The app sends a text answer as the editor's document; the web's form posts it as that document's JSON string.
export const PUT = studentRouteWith(Input, async (_session, { answer, spentSec }, params) => {
  const posted =
    answer.type === 'text' ? { type: 'text' as const, text: answer.text ? JSON.stringify(answer.text) : '' } : answer;
  return Response.json(
    unwrap(
      await saveAnswer({
        submissionId: params.submissionId ?? '',
        itemId: params.itemId ?? '',
        answer: posted,
        spentSec,
      }),
    ),
  );
});
