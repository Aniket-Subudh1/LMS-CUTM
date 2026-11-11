import mongoose from 'mongoose';
import { db } from '@/lib/db';
import { log } from '@/lib/log';
import { Assessment } from '@/lib/models/assessment';
import { Attainment } from '@/lib/models/attainment';
import { Attendance } from '@/lib/models/attendance';
import { AuditLog } from '@/lib/models/audit-log';
import { BankItem } from '@/lib/models/bank-item';
import { Commit } from '@/lib/models/commit';
import { Batch } from '@/lib/models/batch';
import { Course } from '@/lib/models/course';
import { CurriculumEntry } from '@/lib/models/curriculum-entry';
import { EngagementDaily } from '@/lib/models/engagement-daily';
import { Department } from '@/lib/models/department';
import { EndSemMark } from '@/lib/models/end-sem-mark';
import { Enrollment } from '@/lib/models/enrollment';
import { GradeSheet } from '@/lib/models/grade-sheet';
import { InternalMark } from '@/lib/models/internal-mark';
import { Lesson } from '@/lib/models/lesson';
import { LessonProgress } from '@/lib/models/lesson-progress';
import { LiveSession } from '@/lib/models/live-session';
import { PollAnswer } from '@/lib/models/poll-answer';
import { Notification } from '@/lib/models/notification';
import { Otp } from '@/lib/models/otp';
import { Offering } from '@/lib/models/offering';
import { Program } from '@/lib/models/program';
import { Project } from '@/lib/models/project';
import { ProjectReview } from '@/lib/models/project-review';
import { ProjectTask } from '@/lib/models/project-task';
import { RubricMark } from '@/lib/models/rubric-mark';
import { School } from '@/lib/models/school';
import { Setting } from '@/lib/models/setting';
import { Submission } from '@/lib/models/submission';
import { SyncRun } from '@/lib/models/sync-run';
import { Term } from '@/lib/models/term';
import { TestFile } from '@/lib/models/test-file';
import { TestGrant } from '@/lib/models/test-grant';
import { TestLink } from '@/lib/models/test-link';
import { TestStats } from '@/lib/models/test-stats';
import { User } from '@/lib/models/user';

// Creates collections and declared indexes; never drops anything (no syncIndexes()).
const models = [
  User,
  AuditLog,
  Department,
  School,
  Program,
  Batch,
  Term,
  Course,
  CurriculumEntry,
  Lesson,
  LessonProgress,
  Offering,
  Enrollment,
  LiveSession,
  PollAnswer,
  Attendance,
  Assessment,
  Submission,
  InternalMark,
  RubricMark,
  EndSemMark,
  GradeSheet,
  Attainment,
  Project,
  ProjectTask,
  Commit,
  ProjectReview,
  BankItem,
  TestLink,
  TestGrant,
  TestStats,
  TestFile,
  Otp,
  EngagementDaily,
  Notification,
  Setting,
  SyncRun,
];

await db();
for (const m of models) {
  await m.createCollection();
  await m.createIndexes();
  log.info('indexes ensured', { collection: m.collection.collectionName });
}
await mongoose.disconnect();
