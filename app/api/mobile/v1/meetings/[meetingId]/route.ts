import { getMeeting, type Person } from '@/lib/data/meetings';
import { studentRoute } from '@/lib/mobile/route';
import { recordingOf, sessionRowOf } from '@/lib/mobile/shapes';

// M16c (MOB-05, approved by Swagat on 26 Nov 2026): a meeting's page; hosts' extras (guests, passcode) are not sent.
const personOf = ({ id, name, detail }: Person) => ({ id, name, detail });

export const GET = studentRoute(async (_session, _request, { meetingId }) => {
  const m = await getMeeting(meetingId);
  return Response.json({
    id: m.id,
    session: sessionRowOf(m.session),
    owner: personOf(m.owner),
    coHosts: m.coHosts.map(personOf),
    members: m.members.map(personOf),
    canStartAt: m.canStartAt,
    recordings: m.recordings.map(recordingOf),
    canJoin: m.session.status === 'live',
  });
});
