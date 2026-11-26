import { z } from 'zod';
import { proctorBeat } from '@/app/(attempt)/courses/[offeringId]/assessments/[aid]/attempt/actions';
import { studentRouteWith, unwrap } from '@/lib/mobile/route';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): the web's proctoring beat. On a phone, left_page is the app going to
// the background; the server counts it as on the web.
const Input = z.object({
  sessionId: z.uuid(),
  events: z
    .array(z.enum(['left_page', 'fullscreen_exit', 'copy', 'paste', 'camera_off']))
    .max(10)
    .default([]),
});

export const POST = studentRouteWith(Input, async (_session, input, { submissionId = '' }) => {
  const beat = unwrap(await proctorBeat({ submissionId, ...input }));
  if (!beat) return Response.json({ warnings: 0, ended: false, message: null });
  if (beat.state === 'ended') {
    return Response.json({
      warnings: 0,
      ended: true,
      message:
        beat.endedBy === 'warnings'
          ? 'Your attempt was handed in after too many warnings.'
          : beat.endedBy === 'teacher'
            ? 'Your teacher ended your attempt.'
            : 'Your attempt has ended.',
    });
  }
  return Response.json({ warnings: beat.hard, ended: false, message: beat.messages.at(-1)?.text ?? null });
});
