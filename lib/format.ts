import type { AssessmentMode, ItemType, ProctorEvent } from '@/lib/schemas/assessment';
import type { Role } from '@/lib/schemas/common';
import type { EngagementBand, EngagementSignal, EngagementTrend } from '@/lib/schemas/engagement';
import type { RUBRICS } from '@/lib/domain/evaluation';
import { roundHalfUp } from '@/lib/domain/round';
import type { RubricComponent, TheoryPart, Trend } from '@/lib/schemas/marks';
import type { COURSE_TYPES, OfferingNeed } from '@/lib/schemas/structure';

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administrator',
  dean: 'Dean',
  hod: 'Head of department',
  faculty: 'Faculty',
  student: 'Student',
  support: 'Support',
  candidate: 'Candidate',
};

// The courseware's six course types (labels only; the credits decide the features, 01 §6).
export const COURSE_TYPE_LABEL: Record<(typeof COURSE_TYPES)[number], string> = {
  core: 'Core',
  domain: 'Domain',
  skill: 'Skill',
  certificate: 'Certificate',
  advanced_certificate: 'Advanced certificate',
  diploma: 'Diploma',
};

const IST = 'Asia/Kolkata';
const dateFormat = new Intl.DateTimeFormat('en-IN', { timeZone: IST, day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

export function formatDate(date: Date): string {
  return dateFormat.format(date);
}

const dayFormat = new Intl.DateTimeFormat('en-IN', { timeZone: IST, weekday: 'short', day: 'numeric', month: 'short' });

// `Wed, 14 Oct`: a session in a course calendar.
export function formatDay(date: Date): string {
  return dayFormat.format(date);
}

const longDateFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

// `Tuesday, 13 October`: the top bar.
export function formatLongDate(date: Date): string {
  return longDateFormat.format(date);
}

const timeFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

// `10:30 AM`: a live class's start and end on the day it is listed under.
export function formatTime(date: Date): string {
  return timeFormat.format(date).replace(/\b(am|pm)$/i, (m) => m.toUpperCase());
}

const secondFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST,
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

// `10:30:05 AM`: proctoring's log, where seconds matter (TP-08).
export function formatTimeSeconds(date: Date): string {
  return secondFormat.format(date).replace(/\b(am|pm)$/i, (m) => m.toUpperCase());
}

// `12 Oct 2026, 10:30 AM` (08 §7); en-IN prints the meridiem in lower case.
export function formatDateTime(date: Date): string {
  return dateTimeFormat.format(date).replace(/\b(am|pm)$/i, (m) => m.toUpperCase());
}

type Tone = 'success' | 'warning' | 'danger' | 'secondary' | 'outline';

const TONE: Record<string, Tone> = {
  active: 'success',
  current: 'success',
  invited: 'warning',
  draft: 'secondary',
  upcoming: 'secondary',
  disabled: 'danger',
  archived: 'outline',
  closed: 'outline',
  retired: 'outline',
  dropped: 'outline',
  graduated: 'outline',
  completed: 'outline',
  scheduled: 'secondary',
  live: 'danger',
  ended: 'outline',
  cancelled: 'outline',
  running: 'warning',
  succeeded: 'success',
  partial: 'warning',
  failed: 'danger',
  stopped: 'danger',
  // M04: an assessment's window and results, and an attempt as its student or a grader sees it.
  open: 'success',
  late: 'warning',
  results: 'success',
  not_started: 'secondary',
  in_progress: 'warning',
  submitted: 'success',
  graded: 'success',
  to_grade: 'warning',
  missing: 'outline',
  // M10: an engagement band.
  high: 'success',
  medium: 'warning',
  low: 'danger',
};

// The one place a status becomes a Badge variant (08 §4).
export function statusTone(status: string): Tone {
  return TONE[status] ?? 'secondary';
}

// Up to two letters for an avatar: "Asha Mohanty" → "AM".
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((part) => part.length > 0)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

const pctFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

// `74%`, `66.67%` (08 §7): up to two decimals, no trailing zeros.
export function formatPct(value: number): string {
  return `${pctFormat.format(value)}%`;
}

// Marks kept unrounded and shown at 2 dp (07 §1), with no trailing zeros: `28.53`, `12`.
export function formatMarks(value: number): string {
  return pctFormat.format(roundHalfUp(value, 2));
}

const sizeFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });

// File sizes in decimal units, as phones and upload limits state them: `640 MB`, `1.5 GB`.
export function formatBytes(bytes: number): string {
  const [value, unit] =
    bytes >= 1e9
      ? [bytes / 1e9, 'GB']
      : bytes >= 1e6
        ? [bytes / 1e6, 'MB']
        : bytes >= 1e3
          ? [bytes / 1e3, 'KB']
          : [bytes, 'bytes'];
  return `${sizeFormat.format(value)} ${unit}`;
}

// A countdown: `9:05`, `1:02:09`; never below 0.
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

// Video lengths: `45 s`, `12 min`, `1 h 5 min`.
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return minutes % 60 === 0 ? `${minutes / 60} h` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

// Said to everyone who reads a course's outcomes or syllabus but may not change them (CRS-07, Q-27).
export const keptBy = (coordinator: { name: string } | null) =>
  coordinator
    ? `Kept by ${coordinator.name}, the course coordinator.`
    : 'Kept by the administrators until the course has a coordinator.';

// M06 (07 §2–3): the Examination Policy's theory parts, the internal rubrics' criteria, and a student's trend.
export const PART_LABEL: Record<TheoryPart, string> = {
  midTerm1: 'Mid-term I',
  midTerm2: 'Mid-term II',
  assignment: 'Assignment',
  attendance: 'Attendance',
};
export const CRITERION_LABEL: Record<(typeof RUBRICS)[RubricComponent][number], string> = {
  practiceConcept: 'Concept',
  practicePlanning: 'Planning and execution',
  practiceResult: 'Result and interpretation',
  practiceRecord: 'Record',
  practiceConduct: 'Conduct',
  practiceViva: 'Viva',
  projectRelevance: 'Relevance',
  projectLiterature: 'Literature',
  projectMethodology: 'Methodology',
  projectAnalysis: 'Analysis and results',
  projectInterpretation: 'Interpretation',
  projectReport: 'Report',
};
export const TREND_LABEL: Record<Trend, string> = {
  rising: 'Rising',
  dropping: 'Dropping',
  steady: 'Steady',
  insufficient: 'Too few results',
};

// M10 (07 §7): engagement's bands, signals and trend.
export const BAND_LABEL: Record<EngagementBand, string> = { high: 'High', medium: 'Medium', low: 'Low' };
export const NEED_LABEL: Record<OfferingNeed, string> = {
  draft: 'Still a draft',
  no_teacher: 'No teacher',
  no_students: 'No students',
  no_plan: 'No course plan',
  ready: 'Ready',
};
export const SIGNAL_LABEL: Record<EngagementSignal, string> = {
  attendance: 'Live attendance',
  video: 'Videos watched',
  timeliness: 'On-time work',
  practice: 'Practice',
  activity: 'Active days',
};
export const ENGAGEMENT_TREND_LABEL: Record<EngagementTrend, string> = {
  rising: 'Rising',
  steady: 'Steady',
  falling: 'Falling',
  new: 'New',
};

export const MODE_LABEL: Record<AssessmentMode, string> = {
  quiz: 'Quiz',
  written_test: 'Written test',
  assignment: 'Assignment',
  learning_record: 'Learning record',
  lab_record: 'Lab record',
  coding_test: 'Coding test',
  lab_test: 'Lab test',
  coding_competition: 'Coding competition',
};

// The question types in a teacher's words (M04 mock-ups).
export const ITEM_LABEL: Record<ItemType, string> = {
  mcq: 'One answer',
  msq: 'Several answers',
  true_false: 'True or false',
  numeric: 'Number',
  fill_blank: 'Fill in the blanks',
  matching: 'Matching',
  ordering: 'Ordering',
  text: 'Written answer',
  file: 'Upload',
  code: 'Code',
};

// What proctoring noticed, in plain words (TP-08): the grader's log, the monitor and the runner.
export const PROCTOR_EVENT_LABEL: Record<ProctorEvent, string> = {
  fullscreen_exit: 'Left full screen',
  left_page: 'Left the test’s page',
  second_device: 'Opened in a second tab or device',
  copy: 'Tried to copy',
  paste: 'Tried to paste',
  right_click: 'Right-clicked',
  print: 'Tried to print',
  devtools: 'Tried to open developer tools',
  connection_gap: 'Connection lost',
  camera_off: 'Camera off',
};

const ORDINAL = new Intl.PluralRules('en-IN', { type: 'ordinal' });
const ORDINAL_SUFFIX: Record<Intl.LDMLPluralRule, string> = {
  zero: 'th',
  one: 'st',
  two: 'nd',
  few: 'rd',
  many: 'th',
  other: 'th',
};

// 1st, 2nd, 3rd, 11th, 22nd.
export const ordinal = (n: number) => `${n}${ORDINAL_SUFFIX[ORDINAL.select(n)]}`;

// "Due in 2 days" for a deadline badge (08 §7); minutes in the last hour, hours in the last two days.
export function formatDue(due: Date, now: Date): string {
  const minutes = (due.getTime() - now.getTime()) / 60_000;
  if (minutes <= 0) return 'Closed';
  const [n, unit] =
    minutes < 60
      ? [Math.ceil(minutes), 'minute']
      : minutes < 48 * 60
        ? [Math.floor(minutes / 60), 'hour']
        : [Math.floor(minutes / 1440), 'day'];
  return `Due in ${n} ${unit}${n === 1 ? '' : 's'}`;
}
