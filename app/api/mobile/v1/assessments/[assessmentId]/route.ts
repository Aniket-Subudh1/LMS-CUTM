import { getAssessmentPage } from '@/lib/data/assessments';
import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { studentRoute } from '@/lib/mobile/route';
import { Assessment } from '@/lib/models/assessment';
import { Offering } from '@/lib/models/offering';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): an assessment's lobby, the web's student page.
export const GET = studentRoute(async (_session, _request, { assessmentId = '' }) => {
  const p = await getAssessmentPage(assessmentId);
  if (p.view !== 'student') throw new AppError('NOT_FOUND', 'Not found.');
  await db();
  const doc = await Assessment.findById(assessmentId, { offeringId: 1 }).lean();
  const offering = doc?.offeringId ? await Offering.findById(doc.offeringId, { title: 1 }).lean() : null;
  const a = p.assessment;
  const reason = {
    start: null,
    resume: null,
    not_open: `It opens ${formatDateTime(a.opensAt)}.`,
    closed: 'It has closed.',
    no_attempts_left: 'You have used all your attempts.',
  }[p.check];
  return Response.json({
    assessment: {
      id: a.id,
      offeringId: doc?.offeringId ? String(doc.offeringId) : null,
      offeringTitle: offering?.title ?? null,
      title: a.title,
      mode: a.mode,
      questions: a.questions,
      maxMarks: a.maxMarks,
      opensAt: a.opensAt,
      closesAt: a.closesAt,
      lateUntil: a.lateUntil,
      durationMin: a.durationMin,
      attemptsAllowed: a.attemptsAllowed,
      attemptPolicy: a.attemptPolicy,
      instructions: a.instructions,
      resultsPublished: a.resultsPublished,
      sections: a.sections,
      proctoring: a.proctoring,
    },
    state: p.state,
    check: { action: p.check === 'start' || p.check === 'resume' ? p.check : 'none', reason },
    extraMin: p.extraMin,
    attempts: p.attempts,
    hasResult: p.result !== null,
  });
});
