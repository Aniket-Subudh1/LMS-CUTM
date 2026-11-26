import 'server-only';
import type { AssessmentSummary, TestFileState } from '@/lib/data/assessments';
import type { LearnerProgress } from '@/lib/data/content';
import type { LiveSessionRow, RecordingRow, RoomPoll } from '@/lib/data/live';

// M16 (MOB-04…07, approved by Swagat on 26 Nov 2026): small conversions from the DAL's DTOs to the shapes of the student
// app's contract (lms-student-app/docs/05-API-CONTRACT.md). Dates go out as ISO strings through Response.json.

const IST_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });

// A calendar day with no time, as the app's `Day` (YYYY-MM-DD in IST).
export const dayOf = (date: Date): string => IST_DAY.format(date);

export const progressOf = (p: LearnerProgress) => ({
  completed: p.completed,
  published: p.published,
  attendancePct: p.attendancePct,
  watchedMin: p.watchedMin,
  next: p.next
    ? {
        id: p.next.id,
        title: p.next.title,
        moduleId: p.next.moduleId,
        thumbKey: p.next.thumb,
        progressPct: p.next.progressPct,
      }
    : null,
  modules: p.modules,
});

export const noProgress = { completed: 0, published: 0, attendancePct: null, watchedMin: 0, next: null, modules: [] };

// A key's last path part, for a FileRef whose name the DAL does not keep.
export const fileNameOf = (key: string): string => key.split('/').pop() ?? key;

export function page<T>(items: T[], pageNo: number, pageSize: number, total: number) {
  return { items, page: pageNo, pageSize, total };
}

// A class's or meeting's row as the app's `SessionRow`.
export const sessionRowOf = (row: LiveSessionRow) => ({
  id: row.id,
  title: row.title,
  status: row.status,
  state: row.state,
  scheduledStart: row.scheduledStart,
  scheduledEnd: row.scheduledEnd,
  startedAt: row.startedAt,
  endedAt: row.endedAt,
});

export const recordingOf = ({ key, startedAt, durationSec }: RecordingRow) => ({ key, startedAt, durationSec });

export const pollOf = (poll: RoomPoll) => poll;

// A made scorecard or certificate (TP-12): the app downloads it by key through GET /files/url.
export const fileStateOf = (file: TestFileState) =>
  file.state === 'ready'
    ? { state: 'ready', key: file.href.replace(/^\/api\/files\//, ''), madeAt: file.madeAt }
    : file;

export const assessmentRowOf = (
  offeringId: string | null,
  row: AssessmentSummary & { mine: { status: string; attemptsUsed: number; counted: number | null } },
) => ({
  id: row.id,
  offeringId,
  title: row.title,
  mode: row.mode,
  questions: row.questions,
  maxMarks: row.maxMarks,
  opensAt: row.opensAt,
  closesAt: row.closesAt,
  lateUntil: row.lateUntil,
  durationMin: row.durationMin,
  attemptsAllowed: row.attemptsAllowed,
  state: row.state,
  mine: row.mine,
});
