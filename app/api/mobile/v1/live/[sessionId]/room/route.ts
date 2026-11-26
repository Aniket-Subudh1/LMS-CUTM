import { getSession } from '@/lib/data/live';
import { getMeetingRoom } from '@/lib/data/meetings';
import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { studentRoute } from '@/lib/mobile/route';
import { pollOf } from '@/lib/mobile/shapes';
import { LiveSession } from '@/lib/models/live-session';
import { ALL_RIGHTS } from '@/lib/schemas/live';

// M16c (MOB-05, approved by Swagat on 26 Nov 2026): what the app's room screen refetches when the room nudges it. The
// reads are the web's (a class through its course, a meeting through its people). A raised hand is the LiveKit
// attribute `hand`, which the app reads from its own connection (A-242), so `handRaised` is false here.
export const GET = studentRoute(async (_session, _request, { sessionId }) => {
  await db();
  const doc = await LiveSession.findById(sessionId, { kind: 1, offeringId: 1, studentsMay: 1 }).lean();
  if (!doc) throw new AppError('NOT_FOUND', 'Not found.');
  const room =
    doc.kind === 'meeting'
      ? await getMeetingRoom(sessionId)
      : doc.offeringId
        ? await getSession(String(doc.offeringId), sessionId)
        : null;
  if (!room) throw new AppError('NOT_FOUND', 'Not found.');
  return Response.json({
    status: room.session.status,
    rights: { ...ALL_RIGHTS, ...doc.studentsMay },
    polls: room.polls.map(pollOf),
    breakout: room.breakout
      ? { rooms: room.breakout.rooms, closesAt: room.breakout.closesAt, mine: room.breakout.mine }
      : null,
    board: room.board,
    handRaised: false,
  });
});
