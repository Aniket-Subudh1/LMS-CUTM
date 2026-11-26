import { z } from 'zod';
import { joinMeeting } from '@/app/(room)/m/[token]/actions';
import { findLinkedMeeting } from '@/lib/data/meetings';
import { AppError } from '@/lib/errors';
import { joinToken } from '@/lib/integrations/live';
import { publicRoute, unwrap } from '@/lib/mobile/route';
import { ALL_RIGHTS } from '@/lib/schemas/live';

// M16c (MOB-05, approved by Swagat on 26 Nov 2026): the web's joinMeeting (passcode, its limits, the guest's name),
// then the guest room token the web's link page would give, so the app needs no cookie.
const Input = z.object({ passcode: z.string().max(20).default(''), name: z.string().max(80).default('') });

export const POST = publicRoute(Input, async ({ passcode, name }, { token = '' }) => {
  unwrap(await joinMeeting({ token, passcode, name }));
  const linked = await findLinkedMeeting(token);
  if (!linked) throw new AppError('NOT_FOUND', 'This link is no longer valid. Ask a host for a new invitation.');
  const { doc, person } = linked;
  const join = await joinToken({
    roomName: doc.roomName,
    userId: person.id,
    name: person.name ?? person.email,
    role: 'guest',
    rights: { ...ALL_RIGHTS, ...doc.studentsMay },
  });
  return Response.json({ ...join, sessionId: String(doc._id) });
});
