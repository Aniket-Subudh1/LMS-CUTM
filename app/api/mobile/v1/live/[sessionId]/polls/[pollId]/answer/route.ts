import { answerPoll } from '@/app/(room)/actions';
import { noContent, studentRouteWith, unwrap } from '@/lib/mobile/route';
import { objectId } from '@/lib/schemas/common';
import { z } from 'zod';

// M16c (MOB-05, approved by Swagat on 26 Nov 2026): the web's own answer (may change while the poll is open).
export const POST = studentRouteWith(z.object({ optionId: objectId }), async (_session, { optionId }, params) => {
  unwrap(await answerPoll({ sessionId: params.sessionId ?? '', pollId: params.pollId ?? '', optionId }));
  return noContent();
});
