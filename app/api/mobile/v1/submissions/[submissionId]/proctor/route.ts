import { z } from 'zod';
import { proctorBeat } from '@/app/(attempt)/courses/[offeringId]/assessments/[aid]/attempt/actions';
import { db } from '@/lib/db';
import { studentRouteWith, unwrap } from '@/lib/mobile/route';
import { Submission } from '@/lib/models/submission';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): the web's proctoring beat. On a phone, left_page is the app going to
// the background (or losing focus to the notification shade), fullscreen_exit is the app shrunk into split screen or a
// floating window; the server counts them as on the web.
// Approved by Swagat on 28 Nov 2026: the answer also carries what the web runner reads from the beat: whether this
// device is blocked by another one holding the attempt, the deadline (the monitor's extra time), the monitor's
// messages, the warnings on the ending beat and who ended it. Older app builds read only warnings, ended and message.
const Input = z.object({
  sessionId: z.uuid(),
  events: z
    .array(z.enum(['left_page', 'fullscreen_exit', 'copy', 'paste', 'right_click', 'print', 'devtools', 'camera_off']))
    .max(10)
    .default([]),
});

const endedText = {
  warnings: 'Your attempt was handed in after too many warnings.',
  teacher: 'Your teacher ended your attempt.',
  time: 'Your attempt has ended.',
} as const;

export const POST = studentRouteWith(Input, async (session, input, { submissionId = '' }) => {
  const beat = unwrap(await proctorBeat({ submissionId, ...input }));
  if (!beat) {
    return Response.json({
      warnings: 0,
      ended: false,
      endedBy: null,
      blocked: false,
      deadlineAt: null,
      message: null,
      messages: [],
    });
  }
  if (beat.state === 'ended') {
    const endedBy = beat.endedBy ?? null;
    // The ending beat does not carry the tally; read it from the student's own attempt.
    await db();
    const held = await Submission.findOne({ _id: submissionId, studentId: session.viewer.id }, { proctor: 1 }).lean();
    return Response.json({
      warnings: held?.proctor?.hard ?? 0,
      ended: true,
      endedBy,
      blocked: false,
      deadlineAt: null,
      message: endedText[endedBy ?? 'time'],
      messages: [],
    });
  }
  const messages = beat.messages.map((m) => ({ id: m.id, text: m.text, at: m.at }));
  return Response.json({
    warnings: beat.hard,
    ended: false,
    endedBy: null,
    blocked: beat.state === 'blocked',
    deadlineAt: beat.deadlineAt,
    message: messages.at(-1)?.text ?? null,
    messages,
  });
});
