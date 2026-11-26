import { z } from 'zod';
import { roomToken } from '@/app/(room)/actions';
import { studentRouteWith, unwrap } from '@/lib/mobile/route';

// M16c (MOB-05, approved by Swagat on 26 Nov 2026): the web's own room token, for a class or a meeting (room 0) or a
// breakout room.
const Input = z.object({ room: z.number().int().min(0).max(20).default(0) }).default({ room: 0 });

export const POST = studentRouteWith(Input, async (_session, { room }, { sessionId }) =>
  Response.json(unwrap(await roomToken({ sessionId, room }))),
);
