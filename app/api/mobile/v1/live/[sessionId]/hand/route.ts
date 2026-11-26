import { z } from 'zod';
import { lowerHands, raiseHand } from '@/app/(room)/actions';
import { noContent, studentRouteWith, unwrap } from '@/lib/mobile/route';

// M16c (MOB-05, approved by Swagat on 26 Nov 2026): the web's own raise and lower.
export const POST = studentRouteWith(
  z.object({ raised: z.boolean() }),
  async ({ viewer }, { raised }, { sessionId }) => {
    unwrap(raised ? await raiseHand({ sessionId }) : await lowerHands({ sessionId, 'identity[]': [viewer.id] }));
    return noContent();
  },
);
