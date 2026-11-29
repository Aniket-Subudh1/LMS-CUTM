import { z } from 'zod';
import { objectId } from '@/lib/schemas/common';

export const MailSend = z.object({
  to: z.email(),
  subject: z.string().min(1).max(200),
  text: z.string().min(1),
  html: z.string().min(1),
  // M03c T4: a meeting invitation's calendar file (06 §8.7), sent as the message's calendar part.
  calendar: z.object({ method: z.enum(['REQUEST', 'CANCEL']), content: z.string().min(1).max(20_000) }).optional(),
});
export type MailSend = z.infer<typeof MailSend>;

// A job that expands into one `mail/send` per recipient (06 §6). Producers chunk `userIds` to at most 500.
export const MailJob = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('invitation'), userIds: z.array(objectId).min(1).max(500) }),
  z.object({ kind: z.literal('coursePlanPublished'), offeringId: objectId, version: z.number().int().min(1) }),
  // M03c T4: a meeting's invitation (or its cancellation) to the people named; `cancelTo` are people taken off it,
  // whose address the meeting no longer holds. T14: `changed` says the meeting itself changed (people only added get
  // a plain invitation); `resentAt` makes a host's "Send again" a new email rather than a repeat of the last.
  z.object({
    kind: z.literal('meetingInvites'),
    sessionId: objectId,
    sequence: z.number().int().min(0),
    method: z.enum(['REQUEST', 'CANCEL']),
    userIds: z.array(objectId).max(60),
    guestIds: z.array(objectId).max(20),
    cancelTo: z.array(z.object({ email: z.email(), name: z.string().max(120).nullable() })).max(80),
    changed: z.boolean().default(false),
    resentAt: z.number().int().optional(),
  }),
]);
export type MailJob = z.infer<typeof MailJob>;

// `mail/push` (MOB-08): an inbox notice also sent to the phones of its recipients who use the student app. Producers
// chunk `userIds` to at most 500.
const PushNotice = z.object({
  kind: z.string().min(1),
  title: z.string().min(1).max(160),
  href: z.string().min(1).max(240),
});
export const PushJob = z.object({ userIds: z.array(objectId).min(1).max(500), notice: PushNotice });
export type PushJob = z.infer<typeof PushJob>;

// `mail/pushSend`: one request to the push service, so a retry repeats only its own 100 phones.
export const PushSend = z.object({ tokens: z.array(z.string().min(1).max(200)).min(1).max(100), notice: PushNotice });
export type PushSend = z.infer<typeof PushSend>;

// `media/transcodeLesson` (06 §6, M02 T8b): the 480p data-saver copy of a lecture video.
// `fileKey` is the file the job was queued for: a video replaced meanwhile keeps its own frame and copy (06 §6).
export const MediaJob = z.object({ lessonId: objectId, fileKey: z.string().min(1).max(500) });
export type MediaJob = z.infer<typeof MediaJob>;

// `sync/coursewareList` and `sync/coursewarePage` (06 §6, M01b): one courseware import run.
export const CoursewareListJob = z.object({
  syncRunId: objectId,
  mode: z.enum(['new', 'all']),
  page: z.number().int().min(1).max(10_000),
});
export type CoursewareListJob = z.infer<typeof CoursewareListJob>;

// `force` replaces content edited in the LMS (an admin's "Replace with courseware content").
export const CoursewarePageJob = z.object({
  syncRunId: objectId,
  coursewareId: z.number().int().min(1),
  force: z.boolean(),
});
export type CoursewarePageJob = z.infer<typeof CoursewarePageJob>;

// `compute/finalizeLiveSession` and the hourly `compute/liveSweep` (06 §6, M03): derived attendance for a class.
export const FinalizeLiveJob = z.object({ sessionId: objectId });
export type FinalizeLiveJob = z.infer<typeof FinalizeLiveJob>;
export const LiveSweepJob = z.object({});
export type LiveSweepJob = z.infer<typeof LiveSweepJob>;

// `compute/liveControl` (06 §6, M03c T2): a host control that reaches every student in the room — what students may
// do now, or "Mute everyone" (everyone but the host who asked).
export const LiveControlJob = z.discriminatedUnion('op', [
  z.object({ op: z.literal('rights'), sessionId: objectId }),
  z.object({ op: z.literal('muteAll'), sessionId: objectId, byId: objectId, byName: z.string().min(1).max(120) }),
  // M03c T7: close the breakout rooms once their time is up (queued for then; a later close leaves it nothing to do).
  z.object({ op: z.literal('closeBreakouts'), sessionId: objectId }),
  // M03c T13: settle recordings still marked as running with the engine, after a stop or the room closing.
  z.object({ op: z.literal('settleRecordings'), sessionId: objectId }),
]);
export type LiveControlJob = z.infer<typeof LiveControlJob>;

// `compute/assessmentSweep` (06 §6, M04): the hourly 24-hour reminders and the hand-in of expired attempts.
export const AssessmentSweepJob = z.object({});
export type AssessmentSweepJob = z.infer<typeof AssessmentSweepJob>;

// `compute/gradeCode` (06 §6, M04b TP-09): run an attempt's code questions on every test and mark them.
export const GradeCodeJob = z.object({ submissionId: objectId });
export type GradeCodeJob = z.infer<typeof GradeCodeJob>;

// `compute/makeTestFile` (06 §6, M04b TP-12): one PDF or Excel file made from a test's results.
export const MakeTestFileJob = z.object({ fileId: objectId });
export type MakeTestFileJob = z.infer<typeof MakeTestFileJob>;

// `compute/testStats` (06 §6, M04b TP-11): a test's ranks, item analysis, histogram, similarity flags and leaderboard.
export const TestStatsJob = z.object({ assessmentId: objectId });
export type TestStatsJob = z.infer<typeof TestStatsJob>;

// `compute/internalMarks` (06 §6, M06): one credit offering's internal marks worked out again (07 §2–3); and the
// nightly job that queues it for every active credit offering.
export const InternalMarksJob = z.object({ offeringId: objectId });
export type InternalMarksJob = z.infer<typeof InternalMarksJob>;
// `compute/attainment` (06 §6, M09): one credit offering's attainment worked out again (07 §4); `actorId` when someone
// pressed "Work it out again".
export const AttainmentJob = z.object({ offeringId: objectId, actorId: objectId.optional() });
export type AttainmentJob = z.infer<typeof AttainmentJob>;
export const InternalMarksNightlyJob = z.object({});
export type InternalMarksNightlyJob = z.infer<typeof InternalMarksNightlyJob>;

// `compute/engagementSnapshot` (06 §6, M10): one offering's engagement written to its enrolments (07 §7); and the
// nightly job that queues it for every active offering.
export const EngagementSnapshotJob = z.object({ offeringId: objectId });
export type EngagementSnapshotJob = z.infer<typeof EngagementSnapshotJob>;
export const EngagementNightlyJob = z.object({});
export type EngagementNightlyJob = z.infer<typeof EngagementNightlyJob>;

// `sync/githubProject` (06 §6, M07): one project's new commits from its repository; and the nightly job that queues it
// for every active GitHub project with a repository.
export const GithubProjectJob = z.object({ projectId: objectId });
export type GithubProjectJob = z.infer<typeof GithubProjectJob>;
export const GithubNightlyJob = z.object({});
export type GithubNightlyJob = z.infer<typeof GithubNightlyJob>;

// `compute/proctorRetention` (06 §6, M04b): the daily deletion of old proctoring snapshots (05 §8).
export const ProctorRetentionJob = z.object({});
export type ProctorRetentionJob = z.infer<typeof ProctorRetentionJob>;

// `compute/draftQuestions` (06 §6, M04b TP-10): AI drafts into a bank — a course's or one person's — or straight into a
// draft test. `offeringId` is where the bank page was opened, for the notice's link.
export const DraftQuestionsJob = z.object({
  into: z.union([
    z.object({ courseId: objectId }),
    z.object({ ownerId: objectId }),
    z.object({ assessmentId: objectId }),
  ]),
  offeringId: objectId.nullable(),
  requestedBy: objectId,
  topic: z.string().min(1).max(60),
  count: z.number().int().min(1).max(20),
  type: z.enum(['mcq', 'msq', 'true_false', 'numeric', 'text']),
  level: z.enum(['mixed', 'easy', 'medium', 'hard']),
  coIds: z.array(objectId),
});
export type DraftQuestionsJob = z.infer<typeof DraftQuestionsJob>;

// `compute/lockOffering` (06 §6, M08): one course of a "Lock the complete courses" run — worked out again, then
// locked only when every active student's internal marks are complete.
export const LockOfferingJob = z.object({ offeringId: objectId, syncRunId: objectId, actorId: objectId });
export type LockOfferingJob = z.infer<typeof LockOfferingJob>;

// `compute/gradeSheets` (06 §6, M08): a batch's grade sheets for a term worked out again (07 §6).
export const GradeSheetsJob = z.object({ termId: objectId, batchId: objectId, syncRunId: objectId, actorId: objectId });
export type GradeSheetsJob = z.infer<typeof GradeSheetsJob>;
