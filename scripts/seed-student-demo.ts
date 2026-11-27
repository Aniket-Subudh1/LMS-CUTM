// Demo data for trying the student mobile app (M16) with one real student account, on a development database.
// Approved by Swagat, 26 Nov 2026. Everything it writes is tagged so it can be found and removed:
//   department DEMOCSE, programme DEMOBTCSE, term DEMO-2026-ODD, courses DSW30xx, users *@demo.devsomeware.test.
// The student is linked to the demo programme and batch, and enrolled in the demo offerings.
//
//   npx tsx --env-file=.env --conditions=react-server scripts/seed-student-demo.ts --email you@cutm.ac.in --yes
//   … --remove --yes      takes every demo record out again (and unlinks the student)
//
// Each run starts over: it removes the previous demo data first. Uploads a 6 s sample video and a one-page PDF to the
// configured bucket for the lessons.
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import mongoose, { Types } from 'mongoose';
import { recomputeInternalMarks } from '@/lib/data/internal-marks';
import { db } from '@/lib/db';
import { buildKey } from '@/lib/domain/uploads';
import { deleteObjects, uploadFromFile } from '@/lib/integrations/storage';
import { Assessment } from '@/lib/models/assessment';
import { Attendance } from '@/lib/models/attendance';
import { Batch } from '@/lib/models/batch';
import { Course } from '@/lib/models/course';
import { Department } from '@/lib/models/department';
import { Enrollment } from '@/lib/models/enrollment';
import { InternalMark } from '@/lib/models/internal-mark';
import { Lesson } from '@/lib/models/lesson';
import { LessonProgress } from '@/lib/models/lesson-progress';
import { LiveSession } from '@/lib/models/live-session';
import { Notification } from '@/lib/models/notification';
import { Offering } from '@/lib/models/offering';
import { Program } from '@/lib/models/program';
import { Project } from '@/lib/models/project';
import { ProjectTask } from '@/lib/models/project-task';
import { Submission } from '@/lib/models/submission';
import { Term } from '@/lib/models/term';
import { User } from '@/lib/models/user';

const { values } = parseArgs({
  options: {
    email: { type: 'string', default: 'swagat.dash@cutm.ac.in' },
    remove: { type: 'boolean' },
    yes: { type: 'boolean' },
  },
});

const DEPT = 'DEMOCSE';
const PROGRAM = 'DEMOBTCSE';
const TERM = 'DEMO-2026-ODD';
const COURSE_PREFIX = /^DSW30/;
const DEMO_DOMAIN = /@demo\.devsomeware\.test$/;
const DAY = 86_400_000;
const HOUR = 3_600_000;
const now = new Date();
const at = (days: number, hour = 10, minute = 0) => {
  const d = new Date(now.getTime() + days * DAY);
  // IST wall time: UTC + 5:30.
  d.setUTCHours(hour - 5, minute - 30, 0, 0);
  return d;
};
const doc = (...paragraphs: string[]) => ({
  type: 'doc',
  content: paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
});

if (values.yes !== true) {
  console.error('Pass --yes to write to the database named by MONGODB_URI.');
  process.exit(1);
}
if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo data with NODE_ENV=production.');
  process.exit(1);
}

await db();
const host = new URL((process.env.MONGODB_URI ?? '').replace(/^mongodb(\+srv)?:/, 'http:')).host;
console.log(`Database: ${mongoose.connection.db?.databaseName} on ${host}`);

const student = await User.findOne({ email: values.email?.toLowerCase() }, { name: 1, roles: 1 }).lean();
if (!student) throw new Error(`No user ${values.email}`);
if (!student.roles.includes('student')) throw new Error(`${values.email} is not a student`);

// --- Remove the previous demo data ---------------------------------------------------------------------------------
async function removeDemo() {
  const term = await Term.findOne({ code: TERM }, { _id: 1 }).lean();
  const offerings = term ? await Offering.find({ termId: term._id }, { _id: 1 }).lean() : [];
  const offeringIds = offerings.map((o) => o._id);
  const lessons = await Lesson.find({ offeringId: { $in: offeringIds } }, { fileKey: 1, attachments: 1 }).lean();
  const keys = lessons.flatMap((l) => [l.fileKey, ...(l.attachments ?? []).map((a) => a.key)]).filter(Boolean);
  const assessments = await Assessment.find({ offeringId: { $in: offeringIds } }, { _id: 1 }).lean();
  const sessions = await LiveSession.find({ offeringId: { $in: offeringIds } }, { _id: 1 }).lean();
  const ids = offeringIds.map(String);
  await Promise.all([
    Lesson.deleteMany({ offeringId: { $in: offeringIds } }),
    LessonProgress.deleteMany({ offeringId: { $in: offeringIds } }),
    Attendance.deleteMany({ sessionId: { $in: sessions.map((s) => s._id) } }),
    LiveSession.deleteMany({ offeringId: { $in: offeringIds } }),
    Submission.deleteMany({ assessmentId: { $in: assessments.map((a) => a._id) } }),
    Assessment.deleteMany({ offeringId: { $in: offeringIds } }),
    InternalMark.deleteMany({ offeringId: { $in: offeringIds } }),
    Enrollment.deleteMany({ offeringId: { $in: offeringIds } }),
    ProjectTask.deleteMany({ offeringId: { $in: offeringIds } }),
    Project.deleteMany({ offeringId: { $in: offeringIds } }),
    Notification.deleteMany({ href: { $regex: ids.length ? ids.join('|') : '^$' } }),
    Offering.deleteMany({ _id: { $in: offeringIds } }),
  ]);
  await Promise.all([
    Course.deleteMany({ code: COURSE_PREFIX }),
    Term.deleteMany({ code: TERM }),
    Batch.deleteMany({ programId: { $in: (await Program.find({ code: PROGRAM }, { _id: 1 }).lean()).map((p) => p._id) } }),
    Program.deleteMany({ code: PROGRAM }),
    Department.deleteMany({ code: DEPT }),
    User.deleteMany({ email: DEMO_DOMAIN }),
    User.updateOne({ _id: student!._id }, { $unset: { programId: 1, batchId: 1, section: 1 } }),
  ]);
  if (keys.length) await deleteObjects(keys.filter((k): k is string => typeof k === 'string'));
  return offeringIds.length;
}

const removed = await removeDemo();
console.log(`Removed ${removed} demo offerings and their records.`);
if (values.remove) {
  await mongoose.disconnect();
  process.exit(0);
}

// --- Structure -------------------------------------------------------------------------------------------------------
const dept = await Department.create({ code: DEPT, name: 'Computer Science and Engineering' });
const program = await Program.create({
  code: PROGRAM,
  name: 'B.Tech Computer Science and Engineering',
  departmentId: dept._id,
  durationSemesters: 8,
});
const batch = await Batch.create({ programId: program._id, name: '2024–28', startYear: 2024, sections: ['A'] });
const term = await Term.create({
  code: TERM,
  name: 'Odd semester 2026-27',
  academicYear: '2026-27',
  startsOn: at(-120),
  endsOn: at(40),
  status: 'current',
});
await User.updateOne({ _id: student._id }, { $set: { programId: program._id, batchId: batch._id, section: 'A' } });

const [pradeep, lipika, ananya, rohit, sneha] = await User.create([
  { name: 'Dr. Pradeep Sahoo', email: 'pradeep.sahoo@demo.devsomeware.test', roles: ['faculty'], status: 'invited', departmentId: dept._id },
  { name: 'Prof. Lipika Das', email: 'lipika.das@demo.devsomeware.test', roles: ['faculty'], status: 'invited', departmentId: dept._id },
  { name: 'Ananya Mishra', email: 'ananya.mishra@demo.devsomeware.test', roles: ['student'], status: 'invited', rollNo: 'DEMO240102', programId: program._id, batchId: batch._id, section: 'A' },
  { name: 'Rohit Patnaik', email: 'rohit.patnaik@demo.devsomeware.test', roles: ['student'], status: 'invited', rollNo: 'DEMO240103', programId: program._id, batchId: batch._id, section: 'A' },
  { name: 'Sneha Behera', email: 'sneha.behera@demo.devsomeware.test', roles: ['student'], status: 'invited', rollNo: 'DEMO240104', programId: program._id, batchId: batch._id, section: 'A' },
]);
const classmates = [ananya!, rohit!, sneha!];

// --- Files: one short video and one PDF, uploaded once per lesson key --------------------------------------------------
const pdfPath = join(tmpdir(), 'dsw-demo-notes.pdf');
await writeFile(pdfPath, onePagePdf('Devsomeware LMS: lecture notes (demo)'));
const videoPath = join(process.cwd(), 'tests/e2e/fixtures/lecture.mp4');

// --- Courses ---------------------------------------------------------------------------------------------------------
type Spec = {
  code: string;
  title: string;
  credits: { theory: number; practice: number; project: number };
  category: 'ugc' | 'skill';
  faculty: typeof pradeep;
  objectives: string[];
  cos: string[];
  modules: { title: string; hours: string; topics: string; lessons: [string, string, string] }[];
  books: string[];
};
const specs: Spec[] = [
  {
    code: 'DSW3011',
    title: 'Computer Networks',
    credits: { theory: 3, practice: 0, project: 1 },
    category: 'ugc',
    faculty: pradeep,
    objectives: [
      'Explain how data moves through the layers of the Internet protocol stack',
      'Design IPv4 addressing plans with subnetting',
      'Analyse routing, congestion control and reliable transport',
    ],
    cos: [
      'Describe the OSI and TCP/IP reference models',
      'Calculate subnets and plan IPv4 address spaces',
      'Compare distance-vector and link-state routing',
      'Analyse TCP flow and congestion control',
    ],
    modules: [
      { title: 'Network models and the physical layer', hours: '8', topics: 'OSI and TCP/IP models, transmission media, encoding', lessons: ['Why layers? The OSI model', 'TCP/IP in practice', 'RFC 791: the Internet Protocol'] },
      { title: 'IP addressing and routing', hours: '10', topics: 'IPv4, subnetting, CIDR, routing algorithms', lessons: ['Subnet masks, step by step', 'Subnetting worksheet', 'Routing algorithms compared'] },
      { title: 'Transport layer', hours: '9', topics: 'UDP, TCP, flow and congestion control', lessons: ['TCP handshakes and teardown', 'Congestion control notes', 'Beej’s guide to sockets'] },
    ],
    books: ['Computer Networking: A Top-Down Approach, Kurose & Ross', 'Data Communications and Networking, Forouzan'],
  },
  {
    code: 'DSW3012',
    title: 'Database Management Systems',
    credits: { theory: 3, practice: 1, project: 0 },
    category: 'ugc',
    faculty: lipika,
    objectives: ['Model data with ER diagrams and the relational model', 'Write correct and efficient SQL', 'Explain transactions, concurrency and recovery'],
    cos: ['Draw ER models for real requirements', 'Write SQL queries with joins and aggregates', 'Normalise relations to 3NF and BCNF', 'Explain ACID transactions and locking'],
    modules: [
      { title: 'Data models', hours: '7', topics: 'ER model, relational model, keys', lessons: ['From ER diagrams to tables', 'ER modelling exercise', 'PostgreSQL tutorial'] },
      { title: 'SQL', hours: '10', topics: 'Queries, joins, aggregates, views', lessons: ['Joins explained', 'SQL practice set', 'SQLBolt interactive lessons'] },
      { title: 'Transactions', hours: '8', topics: 'ACID, schedules, locking, recovery', lessons: ['ACID in five minutes', 'Concurrency control notes', 'Isolation levels in PostgreSQL'] },
    ],
    books: ['Database System Concepts, Silberschatz, Korth & Sudarshan'],
  },
  {
    code: 'DSW3013',
    title: 'Operating Systems',
    credits: { theory: 3, practice: 1, project: 0 },
    category: 'ugc',
    faculty: pradeep,
    objectives: ['Explain processes, threads and scheduling', 'Reason about synchronisation and deadlock', 'Describe memory management and file systems'],
    cos: ['Compare CPU scheduling algorithms', 'Solve synchronisation problems with semaphores', 'Explain paging and virtual memory', 'Describe file system structures'],
    modules: [
      { title: 'Processes and threads', hours: '9', topics: 'Process states, threads, scheduling', lessons: ['What is a process?', 'Scheduling cheat sheet', 'OSTEP: CPU virtualisation'] },
      { title: 'Concurrency', hours: '9', topics: 'Locks, semaphores, deadlock', lessons: ['Race conditions live', 'Semaphore problems', 'The dining philosophers'] },
      { title: 'Memory', hours: '8', topics: 'Paging, TLB, virtual memory', lessons: ['Paging, visually', 'Page replacement notes', 'OSTEP: memory virtualisation'] },
    ],
    books: ['Operating System Concepts, Silberschatz, Galvin & Gagne', 'Operating Systems: Three Easy Pieces, Arpaci-Dusseau'],
  },
  {
    code: 'DSW3014',
    title: 'Professional Communication',
    credits: { theory: 0, practice: 0, project: 0 },
    category: 'skill',
    faculty: lipika,
    objectives: ['Write clear emails and reports', 'Present confidently to an audience'],
    cos: ['Write a structured professional email', 'Deliver a five-minute presentation'],
    modules: [
      { title: 'Writing at work', hours: '4', topics: 'Emails, reports, tone', lessons: ['Emails that get answered', 'Report template', 'Plain English guide'] },
      { title: 'Speaking', hours: '4', topics: 'Presentations, interviews', lessons: ['Presenting with confidence', 'Slide checklist', 'TED: how to speak'] },
    ],
    books: ['Technical Communication, Meenakshi Raman & Sangeeta Sharma'],
  },
];
const LINKS = [
  'https://www.rfc-editor.org/rfc/rfc791',
  'https://beej.us/guide/bgnet/',
  'https://www.postgresql.org/docs/current/tutorial.html',
  'https://sqlbolt.com/',
  'https://pages.cs.wisc.edu/~remzi/OSTEP/',
  'https://www.plainenglish.co.uk/how-to-write-in-plain-english.html',
];
const BLOOMS = ['remember', 'understand', 'apply', 'analyse'] as const;

let seededLessons = 0;
for (const [index, spec] of specs.entries()) {
  const coIds = spec.cos.map(() => new Types.ObjectId());
  const course = await Course.create({
    code: spec.code,
    title: spec.title,
    type: spec.category === 'skill' ? 'skill' : 'core',
    credits: spec.credits,
    status: 'active',
    coordinatorId: spec.faculty!._id,
    objectives: spec.objectives,
    cos: spec.cos.map((statement, i) => ({ _id: coIds[i], code: `CO${i + 1}`, statement, bloomLevels: [BLOOMS[i % 4]] })),
    coSeq: spec.cos.length,
    coMap: spec.category === 'ugc' ? coIds.flatMap((coId, i) => [{ coId, outcome: `PO${i + 1}`, level: 3 }, { coId, outcome: 'PO2', level: 2 }]) : [],
    modules: spec.modules.map((m) => ({ title: m.title, hours: m.hours, topics: m.topics, practicals: [] })),
    textbooks: spec.books,
    sessionPlan: spec.modules.flatMap((m) => [{ topic: m.title, kind: 'theory' }]),
  });
  const moduleIds = spec.modules.map(() => new Types.ObjectId());
  const calendar = Array.from({ length: 12 }, (_, i) => ({
    date: at(-42 + i * 7),
    topic: `${spec.modules[i % spec.modules.length]!.title}: session ${Math.floor(i / spec.modules.length) + 1}`,
    coIds: [coIds[i % coIds.length]],
    kind: 'theory',
  }));
  const offering = await Offering.create({
    courseId: course._id,
    termId: term._id,
    batchId: batch._id,
    section: 'A',
    programId: program._id,
    departmentId: dept._id,
    category: spec.category,
    title: `${spec.code} · ${spec.title} · 2026-ODD · A`,
    facultyIds: [spec.faculty!._id],
    credits: spec.credits,
    projectMode: spec.credits.project > 0 ? 'tracker' : null,
    modules: spec.modules.map((m, i) => ({ _id: moduleIds[i], title: m.title, order: i + 1, summary: m.topics })),
    plan: {
      doc: doc(
        `${spec.title} runs for the whole odd semester, three hours a week.`,
        'Each week opens with a lecture, followed by a short quiz on the lessons. Bring your questions to the live class.',
        'Internal marks: two mid-term tests and assignments. Attendance below 75% blocks the end-semester exam.',
      ),
      version: 1,
      publishedAt: at(-60),
      publishedBy: spec.faculty!._id,
      changedAt: at(-60),
    },
    calendar,
    status: 'active',
  });
  const offeringId = String(offering._id);
  await Enrollment.insertMany(
    [student._id, ...classmates.map((c) => c._id)].map((studentId) => ({ offeringId: offering._id, studentId, status: 'active' })),
  );

  // Lessons: in each module a video, a PDF and a link.
  for (const [m, mod] of spec.modules.entries()) {
    const [videoTitle, docTitle, linkTitle] = mod.lessons;
    const videoKey = buildKey('lesson-video', offeringId, String(spec.faculty!._id), crypto.randomUUID(), 'video/mp4');
    const pdfKey = buildKey('lesson-doc', offeringId, String(spec.faculty!._id), crypto.randomUUID(), 'application/pdf');
    await Promise.all([uploadFromFile(videoKey, videoPath, 'video/mp4'), uploadFromFile(pdfKey, pdfPath, 'application/pdf')]);
    const published = at(-50 + m * 10);
    const lessons = await Lesson.insertMany([
      {
        offeringId: offering._id, moduleId: moduleIds[m], order: 1, kind: 'video', title: videoTitle,
        description: doc(`A short lecture on ${mod.topics.toLowerCase()}.`),
        fileKey: videoKey, fileName: 'lecture.mp4', contentType: 'video/mp4', size: 69_825, durationSec: 6, transcode: 'ready',
        published: true, publishedAt: published,
      },
      {
        offeringId: offering._id, moduleId: moduleIds[m], order: 2, kind: 'document', title: docTitle,
        fileKey: pdfKey, fileName: `${docTitle}.pdf`, contentType: 'application/pdf', size: 900,
        published: true, publishedAt: published,
      },
      {
        offeringId: offering._id, moduleId: moduleIds[m], order: 3, kind: 'link', title: linkTitle,
        url: LINKS[(index * 2 + m) % LINKS.length], published: true, publishedAt: published,
      },
    ]);
    seededLessons += lessons.length;
    // The student finished the first module, is half way through the second's video, and has not started the rest.
    if (m === 0) {
      await LessonProgress.insertMany(
        lessons.map((l) => ({ lessonId: l._id, offeringId: offering._id, studentId: student._id, openedAt: at(-30), completedAt: at(-29), progressPct: 100, watchedSec: l.kind === 'video' ? 6 : 0, ranges: l.kind === 'video' ? [[0, 6]] : [] })),
      );
    } else if (m === 1) {
      await LessonProgress.create({ lessonId: lessons[0]!._id, offeringId: offering._id, studentId: student._id, openedAt: at(-index - 1, 19), lastBeaconAt: new Date(now.getTime() - (index + 1) * 3 * HOUR), progressPct: 50, watchedSec: 3, ranges: [[0, 3]] });
    }
  }

  // Live classes: four held (three attended), one later today and one next week.
  const held = [-21, -14, -7, -2];
  for (const [i, days] of held.entries()) {
    const start = at(days, 10 + index);
    const session = await LiveSession.create({
      offeringId: offering._id, kind: 'class', title: calendar[i * 2]!.topic, scheduledStart: start,
      scheduledEnd: new Date(start.getTime() + HOUR), startedAt: start, endedAt: new Date(start.getTime() + HOUR),
      status: 'ended', roomName: `demo-${new Types.ObjectId()}`, attendanceMode: 'derived', finalizedAt: new Date(start.getTime() + 2 * HOUR),
      createdBy: spec.faculty!._id,
    });
    const present = i !== 2;
    await Attendance.create({
      sessionId: session._id, offeringId: offering._id, studentId: student._id, status: present ? 'present' : 'absent',
      source: 'derived', presenceSec: present ? 3_300 : 300, focusedSec: present ? 2_900 : 120,
    });
  }
  // "Today" is when the seed runs: a class 30 minutes from now (staggered per course), and one next week. Run the seed
  // again on another day to have a class today then.
  const upcoming = [new Date(now.getTime() + (30 + index * 20) * 60_000), at(7, 11)];
  for (const [n, start] of upcoming.entries()) {
    const days = n;
    await LiveSession.create({
      offeringId: offering._id, kind: 'class', title: calendar[8 + (days ? 1 : 0)]!.topic, scheduledStart: start,
      scheduledEnd: new Date(start.getTime() + HOUR), status: 'scheduled', roomName: `demo-${new Types.ObjectId()}`,
      attendanceMode: 'derived', createdBy: spec.faculty!._id,
    });
  }

  // Assessments (credit courses): an open quiz, an assignment due soon, and a marked mid-term with results out.
  if (spec.category === 'ugc') {
    const mcq = (prompt: string, options: string[], right: number, coId: Types.ObjectId) => {
      const ids = options.map(() => new Types.ObjectId());
      return {
        _id: new Types.ObjectId(), type: 'mcq', prompt: doc(prompt), maxMarks: 2, coIds: [coId],
        options: options.map((text, i) => ({ _id: ids[i], text })), answer: { optionId: ids[right] },
      };
    };
    const quizItems = [
      mcq(`Which layer of the stack is responsible for the topic "${spec.modules[0]!.title}"?`, ['Application', 'Transport', 'Network', 'It depends on the design'], 3, coIds[0]!),
      mcq(`Pick the best description of ${spec.cos[1]!.toLowerCase()}.`, ['A definition', 'A procedure', 'A comparison', 'All of these'], 3, coIds[1]!),
      { _id: new Types.ObjectId(), type: 'true_false', prompt: doc(`${spec.title} is taught in the odd semester.`), maxMarks: 1, coIds: [coIds[2]!], answer: { truth: true } },
      { _id: new Types.ObjectId(), type: 'numeric', prompt: doc('How many modules does this course have?'), maxMarks: 1, coIds: [coIds[0]!], answer: { value: spec.modules.length, tolerance: 0 } },
    ];
    await Assessment.create({
      offeringId: offering._id, mode: 'quiz', title: `Weekly quiz: ${spec.modules[1]!.title}`, items: quizItems, maxMarks: 6,
      opensAt: at(-1, 9), closesAt: at(2, 23, 59), durationMin: 15, attemptsAllowed: 2, status: 'published', createdBy: spec.faculty!._id,
      instructions: doc('Four questions, fifteen minutes. Your best attempt counts.'),
    });
    await Assessment.create({
      offeringId: offering._id, mode: 'assignment', countsToward: 'assignment', title: `Assignment 2: ${spec.modules[2]?.title ?? spec.modules[1]!.title}`,
      items: [{ _id: new Types.ObjectId(), type: 'text', prompt: doc(`In 300 words, ${spec.cos[3]?.toLowerCase() ?? spec.cos[0]!.toLowerCase()}.`), maxMarks: 10, coIds: [coIds[3] ?? coIds[0]!] }],
      maxMarks: 10, opensAt: at(-5, 9), closesAt: at(3, 23, 59), status: 'published', createdBy: spec.faculty!._id,
    });
    const midterm = await Assessment.create({
      offeringId: offering._id, mode: 'written_test', countsToward: 'midTerm1', title: 'Mid-term test 1', items: quizItems, maxMarks: 6,
      opensAt: at(-20, 10), closesAt: at(-20, 11), durationMin: 60, status: 'results_published', createdBy: spec.faculty!._id,
    });
    const marks = [2, 2, 1, index % 2 === 0 ? 1 : 0];
    await Submission.create({
      assessmentId: midterm._id, offeringId: offering._id, studentId: student._id, attemptNo: 1, status: 'graded',
      startedAt: midterm.opensAt, deadlineAt: midterm.closesAt, submittedAt: new Date(midterm.opensAt.getTime() + 40 * 60_000),
      paper: midterm.items,
      scores: Object.fromEntries(midterm.items.map((item, q) => [String(item._id), { marks: marks[q], by: 'auto' }])),
      total: marks.reduce((sum, m) => sum + m, 0),
    });
    await recomputeInternalMarks(offeringId, now);
  }

  // A team project with a task board (courses with project credits).
  if (spec.credits.project > 0) {
    const project = await Project.create({
      offeringId: offering._id, title: 'Campus Wi-Fi health monitor', mode: 'tracker',
      description: doc('Measure latency and packet loss across campus access points and show the results on a dashboard.'),
      memberIds: [student._id, ananya!._id, rohit!._id], guideId: spec.faculty!._id, startsOn: at(-45), dueOn: at(30),
    });
    const tasks: [string, Types.ObjectId, 'backlog' | 'in_progress' | 'review' | 'done', number][] = [
      ['Survey the access points in the main block', student._id, 'done', -20],
      ['Write the ping and loss collector', student._id, 'in_progress', 3],
      ['Design the dashboard layout', ananya!._id, 'review', 1],
      ['Store readings in PostgreSQL', rohit!._id, 'backlog', 10],
      ['Draft the mid-review slides', student._id, 'backlog', 6],
    ];
    await ProjectTask.insertMany(
      tasks.map(([title, assigneeId, status, due]) => ({
        projectId: project._id, offeringId: offering._id, title, assigneeId, status, dueAt: at(due, 18),
        doneAt: status === 'done' ? at(due - 1, 17) : null, createdBy: spec.faculty!._id,
        history: [{ status, at: at(-25), by: spec.faculty!._id }],
      })),
    );
  }

  // Notifications, newest first in the inbox.
  const base = `/courses/${offeringId}`;
  const notes = [
    { userId: student._id, kind: 'plan.published', title: `Course plan published: ${spec.title}`, href: `${base}/plan`, createdAt: at(-60), readAt: at(-59), expiresAt: at(120) },
    { userId: student._id, kind: 'live.scheduled', title: `Live class today: ${spec.title}`, href: `${base}/live`, createdAt: at(0, 8), expiresAt: at(120) },
    ...(spec.category === 'ugc'
      ? [
          { userId: student._id, kind: 'assessment.published', title: `New quiz in ${spec.title}`, href: `${base}/assessments`, createdAt: at(-1, 9), expiresAt: at(120) },
          { userId: student._id, kind: 'results.published', title: `Mid-term test 1 results are out: ${spec.title}`, href: `${base}/assessments`, createdAt: at(-15), readAt: index === 0 ? null : at(-14), expiresAt: at(120) },
        ]
      : []),
    ...(spec.credits.project > 0
      ? [{ userId: student._id, kind: 'task.assigned', title: 'You were assigned: Draft the mid-review slides', href: `${base}/projects`, createdAt: at(-1, 15), expiresAt: at(120) }]
      : []),
  ];
  // Their own times, not "now": timestamps off, so the inbox shows a believable history.
  await Notification.insertMany(
    notes.map((n) => ({ ...n, updatedAt: n.createdAt })),
    { timestamps: false },
  );
  console.log(`Seeded ${spec.code} · ${spec.title}`);
}

console.log(
  `Done: ${specs.length} courses, ${seededLessons} lessons, live classes, assessments, a project and notifications for ${student.name}.`,
);
await mongoose.disconnect();

// A minimal one-page PDF with a line of text, with a correct cross-reference table.
function onePagePdf(text: string): Buffer {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const stream = `BT /F1 20 Tf 72 760 Td (${text.replace(/[()\\]/g, '')}) Tj ET`;
  objects[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
