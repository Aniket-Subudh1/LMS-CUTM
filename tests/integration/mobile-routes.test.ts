// M16b–M16e (MOB-04…07; approved by Swagat on 26 Nov 2026): the student app's course, live, assessment and account
// routes, called as the app calls them, with a bearer token and no cookie.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Types } from 'mongoose';
import { POST as startAttempt } from '@/app/api/mobile/v1/assessments/[assessmentId]/attempts/route';
import { GET as attemptOf } from '@/app/api/mobile/v1/assessments/[assessmentId]/attempt/route';
import { GET as results } from '@/app/api/mobile/v1/assessments/[assessmentId]/results/route';
import { GET as assessmentPage } from '@/app/api/mobile/v1/assessments/[assessmentId]/route';
import { POST as signIn } from '@/app/api/mobile/v1/auth/sign-in/route';
import { GET as courseAssessments } from '@/app/api/mobile/v1/courses/[offeringId]/assessments/route';
import { POST as complete } from '@/app/api/mobile/v1/courses/[offeringId]/content/[lessonId]/complete/route';
import { GET as lessonOf } from '@/app/api/mobile/v1/courses/[offeringId]/content/[lessonId]/route';
import { GET as contentOf } from '@/app/api/mobile/v1/courses/[offeringId]/content/route';
import { GET as classPage } from '@/app/api/mobile/v1/courses/[offeringId]/live/[sessionId]/route';
import { GET as liveTab } from '@/app/api/mobile/v1/courses/[offeringId]/live/route';
import { GET as plan } from '@/app/api/mobile/v1/courses/[offeringId]/plan/route';
import { GET as course } from '@/app/api/mobile/v1/courses/[offeringId]/route';
import { GET as courses } from '@/app/api/mobile/v1/courses/route';
import { GET as fileUrl } from '@/app/api/mobile/v1/files/url/route';
import { GET as home } from '@/app/api/mobile/v1/home/route';
import { POST as join } from '@/app/api/mobile/v1/live/[sessionId]/join/route';
import { POST as readOne } from '@/app/api/mobile/v1/notifications/[id]/read/route';
import { POST as readAll } from '@/app/api/mobile/v1/notifications/read-all/route';
import { GET as notifications } from '@/app/api/mobile/v1/notifications/route';
import { GET as unread } from '@/app/api/mobile/v1/notifications/unread-count/route';
import { PUT as saveAnswer } from '@/app/api/mobile/v1/submissions/[submissionId]/answers/[itemId]/route';
import { POST as submit } from '@/app/api/mobile/v1/submissions/[submissionId]/submit/route';
import { POST as upload } from '@/app/api/mobile/v1/uploads/route';
import { listMyOfferings } from '@/lib/data/workspace';
import { hashPassword } from '@/lib/auth/password';
import { db } from '@/lib/db';
import { buildKey } from '@/lib/domain/uploads';
import { Assessment } from '@/lib/models/assessment';
import { Course } from '@/lib/models/course';
import { Enrollment } from '@/lib/models/enrollment';
import { Lesson } from '@/lib/models/lesson';
import { LessonProgress } from '@/lib/models/lesson-progress';
import { LiveSession } from '@/lib/models/live-session';
import { Notification } from '@/lib/models/notification';
import { Offering } from '@/lib/models/offering';
import { Submission } from '@/lib/models/submission';
import { mailQueue, redis } from '@/lib/queue';
import { enroll, makeAssessment, makeCourse, makeOffering, makeUser, newId, signInAs } from '../factories';
import { browser, switchBrowser } from '../next-request';

const { presignUpload, presignDownload } = vi.hoisted(() => ({
  presignUpload: vi.fn(async (key: string) => `https://storage.test/put/${key}`),
  presignDownload: vi.fn(
    async (key: string, fileName: string) =>
      `https://storage.test/get/${key}?response-content-disposition=${encodeURIComponent(`attachment; filename="${fileName}"`)}`,
  ),
}));
vi.mock('@/lib/integrations/storage', () => ({ presignUpload, presignDownload, deleteObjects: vi.fn() }));
vi.mock('@/lib/integrations/live', () => ({
  joinToken: vi.fn(async ({ userId }: { userId: string }) => ({ serverUrl: 'wss://live.test', token: `t-${userId}` })),
  setHand: vi.fn(),
  tell: vi.fn(),
  recordingEnabled: () => false,
}));

const PASSWORD = 'correct-horse-1';
const MIN = 60_000;
const doc = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

let token = '';
const w = {
  studentId: new Types.ObjectId(),
  outsiderToken: '',
  offeringId: '',
  moduleId: newId(),
  docLessonId: '',
  videoKey: '',
  videoLessonId: '',
  sessionId: '',
  aid: '',
  pickId: newId(),
  right: newId(),
};

// The app's call: a bearer token on the request, which the DAL's getViewer() reads through headers().
function call(as: string, path = '/', init: RequestInit = {}): Request {
  switchBrowser(new Map());
  browser.authorization = as ? `Bearer ${as}` : null;
  return new Request(`http://localhost/api/mobile/v1${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(as ? { authorization: `Bearer ${as}` } : {}) },
  });
}
const params = <T extends Record<string, string>>(p: T) => ({ params: Promise.resolve(p) });
const json = (body: unknown) => ({ method: 'POST', body: JSON.stringify(body) });

async function tokenOf(email: string): Promise<string> {
  switchBrowser(new Map(), `192.0.2.${Math.floor(Math.random() * 200) + 1}`);
  const res = await signIn(new Request('http://localhost', json({ email, password: PASSWORD })));
  expect(res.status).toBe(200);
  return ((await res.json()) as { token: string }).token;
}

beforeAll(async () => {
  await db();
  await Promise.all(
    [Assessment, Course, Enrollment, Lesson, LessonProgress, LiveSession, Notification, Offering, Submission].map(
      async (m) => {
        await m.createCollection();
        await m.createIndexes();
      },
    ),
  );
  const passwordHash = await hashPassword(PASSWORD);
  const [student, outsider, faculty] = await Promise.all([
    makeUser({ email: 'app.student@cutm.test', passwordHash }),
    makeUser({ email: 'app.outsider@cutm.test', passwordHash }),
    makeUser({ roles: ['faculty'] }),
  ]);
  w.studentId = student._id;
  const c = await makeCourse({ objectives: ['Write C programs'] });
  const offering = await makeOffering({
    courseId: c._id,
    facultyIds: [faculty._id],
    credits: { theory: 3, practice: 0, project: 0 },
  });
  w.offeringId = String(offering._id);
  await Offering.updateOne(
    { _id: offering._id },
    { $push: { modules: { _id: w.moduleId, title: 'Unit 1', order: 1 } } },
  );
  await enroll(offering._id, student._id);
  w.videoKey = buildKey('lesson-video', w.offeringId, String(faculty._id), crypto.randomUUID(), 'video/mp4');
  const [video, reading] = await Lesson.create([
    {
      offeringId: offering._id,
      moduleId: w.moduleId,
      order: 1,
      kind: 'video',
      title: 'Lecture',
      fileKey: w.videoKey,
      fileName: 'lecture.mp4',
      contentType: 'video/mp4',
      size: 1_000,
      durationSec: 100,
      published: true,
    },
    {
      offeringId: offering._id,
      moduleId: w.moduleId,
      order: 2,
      kind: 'link',
      title: 'Reading',
      url: 'https://example.test',
      published: true,
    },
  ]);
  w.videoLessonId = String(video._id);
  w.docLessonId = String(reading._id);
  const start = new Date(Date.now() - 10 * MIN);
  const sessionId = newId();
  await LiveSession.create({
    _id: sessionId,
    offeringId: offering._id,
    title: 'Pointers',
    scheduledStart: start,
    scheduledEnd: new Date(start.getTime() + 60 * MIN),
    status: 'live',
    startedAt: start,
    roomName: `ls-${sessionId}`,
    attendanceMode: 'derived',
    createdBy: faculty._id,
  });
  w.sessionId = String(sessionId);
  const a = await makeAssessment({
    offeringId: offering._id,
    maxMarks: 2,
    items: [
      {
        _id: w.pickId,
        type: 'mcq',
        prompt: doc('Pick one'),
        maxMarks: 2,
        options: [
          { _id: newId(), text: 'Wrong' },
          { _id: w.right, text: 'Right' },
        ],
        answer: { optionId: w.right },
      },
    ],
  });
  w.aid = String(a._id);
  const expiresAt = new Date(Date.now() + 86_400_000);
  await Notification.create([
    {
      userId: student._id,
      kind: 'plan.published',
      title: 'Plan out',
      href: `/courses/${w.offeringId}/plan`,
      expiresAt,
    },
    { userId: student._id, kind: 'live.started', title: 'Live now', href: `/courses/${w.offeringId}/live`, expiresAt },
  ]);
  token = await tokenOf(student.email);
  w.outsiderToken = await tokenOf(outsider.email);
});

afterAll(async () => {
  await mailQueue().close();
  await redis().quit();
});

describe('without a token', () => {
  it('answers 401 in the app’s error shape', async () => {
    const res = await home(call(''));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ code: 'UNAUTHENTICATED', message: 'Please sign in again.' });
  });
});

describe('home and courses (M16b)', () => {
  it('gives the student their Home', async () => {
    const res = await home(call(token));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.summary.courses).toBe(1);
    expect(body.unread).toBe(2);
    expect(body.dueSoon.map((r: { id: string }) => r.id)).toContain(w.aid);
  });

  it('lists the student’s courses as the web does, with the status filter', async () => {
    const res = await courses(call(token, '/courses?page=1'));
    const body = await res.json();
    expect(body).toMatchObject({ page: 1, pageSize: 10, total: 1 });
    expect(body.items[0]).toMatchObject({
      id: w.offeringId,
      category: 'ugc',
      progress: { completed: 0, published: 2 },
    });
    expect((await (await courses(call(token, '/courses?status=completed'))).json()).total).toBe(0);
    // The filter is new and optional: the web's call without it is unchanged.
    await signInAs({ _id: w.studentId, sessionVersion: 1 });
    expect((await listMyOfferings(1, {})).total).toBe(1);
  });

  it('opens the course, with the web’s tabs, and hides it from a student not enrolled', async () => {
    const res = await course(call(token), params({ offeringId: w.offeringId }));
    expect(await res.json()).toMatchObject({
      id: w.offeringId,
      tabs: ['overview', 'content', 'plan', 'live', 'syllabus', 'outcomes', 'assessments', 'records', 'marks'],
    });
    const other = await course(call(w.outsiderToken), params({ offeringId: w.offeringId }));
    expect(other.status).toBe(404);
    expect((await course(call(token), params({ offeringId: 'not-an-id' }))).status).toBe(404);
  });

  it('answers 404 for a plan that is not published', async () => {
    expect((await plan(call(token), params({ offeringId: w.offeringId }))).status).toBe(404);
  });

  it('lists the lessons, opens one, and completes a link through the web’s action', async () => {
    const content = await (await contentOf(call(token), params({ offeringId: w.offeringId }))).json();
    expect(content.modules[0].lessons.map((l: { id: string }) => l.id)).toEqual([w.videoLessonId, w.docLessonId]);
    const lesson = await (
      await lessonOf(call(token), params({ offeringId: w.offeringId, lessonId: w.videoLessonId }))
    ).json();
    expect(lesson).toMatchObject({
      file: { key: w.videoKey, fileName: 'lecture.mp4' },
      prev: null,
      next: { id: w.docLessonId, title: 'Reading' },
    });
    const done = await complete(
      call(token, '', { method: 'POST' }),
      params({ offeringId: w.offeringId, lessonId: w.docLessonId }),
    );
    expect(done.status).toBe(204);
    expect(
      await LessonProgress.exists({ lessonId: w.docLessonId, studentId: w.studentId, progressPct: 100 }),
    ).not.toBeNull();
    const video = await complete(
      call(token, '', { method: 'POST' }),
      params({ offeringId: w.offeringId, lessonId: w.videoLessonId }),
    );
    expect(video.status).toBe(400);
  });

  it('gives a file’s URL through the web’s download check, and none to an outsider', async () => {
    const res = await fileUrl(call(token, `/files/url?key=${encodeURIComponent(w.videoKey)}`));
    expect(await res.json()).toMatchObject({ contentType: 'video/mp4', fileName: 'lecture.mp4' });
    const other = await fileUrl(call(w.outsiderToken, `/files/url?key=${encodeURIComponent(w.videoKey)}`));
    expect(other.status).toBe(404);
  });
});

describe('live (M16c)', () => {
  it('lists the class and joins it through the web’s room token', async () => {
    const tab = await (await liveTab(call(token, '/live'), params({ offeringId: w.offeringId }))).json();
    expect(tab.live.map((s: { id: string }) => s.id)).toEqual([w.sessionId]);
    const page = await (
      await classPage(call(token), params({ offeringId: w.offeringId, sessionId: w.sessionId }))
    ).json();
    expect(page).toMatchObject({ canJoin: true, removed: false, session: { id: w.sessionId, status: 'live' } });
    const res = await join(call(token, '', json({})), params({ sessionId: w.sessionId }));
    expect(await res.json()).toEqual({ serverUrl: 'wss://live.test', token: `t-${String(w.studentId)}` });
    expect((await join(call(w.outsiderToken, '', json({})), params({ sessionId: w.sessionId }))).status).toBe(404);
  });
});

describe('an assessment (M16d)', () => {
  it('lists it, starts, saves, hands in, and keeps the result back until it is published', async () => {
    const list = await (await courseAssessments(call(token, '/a'), params({ offeringId: w.offeringId }))).json();
    expect(list.items[0]).toMatchObject({ id: w.aid, offeringId: w.offeringId, mine: { status: 'not_started' } });
    const lobby = await (await assessmentPage(call(token), params({ assessmentId: w.aid }))).json();
    expect(lobby).toMatchObject({ check: { action: 'start', reason: null }, hasResult: false });

    const started = await startAttempt(call(token, '', json({ agree: true })), params({ assessmentId: w.aid }));
    expect(started.status).toBe(200);
    const { submissionId } = (await started.json()) as { submissionId: string };
    const attempt = await (await attemptOf(call(token), params({ assessmentId: w.aid }))).json();
    expect(attempt).toMatchObject({ submissionId, offeringId: w.offeringId, serverNow: expect.any(String) });
    expect(JSON.stringify(attempt)).not.toContain('"answer"');

    const saved = await saveAnswer(
      call(token, '', {
        method: 'PUT',
        body: JSON.stringify({ answer: { type: 'mcq', optionId: String(w.right) }, spentSec: 5 }),
      }),
      params({ submissionId, itemId: String(w.pickId) }),
    );
    expect(await saved.json()).toEqual({ savedAt: expect.any(String) });

    const handedIn = await submit(call(token, '', { method: 'POST' }), params({ submissionId }));
    expect(await handedIn.json()).toEqual({ submittedAt: expect.any(String) });
    const again = await submit(call(token, '', { method: 'POST' }), params({ submissionId }));
    expect(again.status).toBe(409);
    expect((await results(call(token), params({ assessmentId: w.aid }))).status).toBe(404);
    expect((await Submission.findById(submissionId).lean())?.status).not.toBe('in_progress');
  });

  it('asks for an answer-file upload by attempt, and refuses another person’s attempt', async () => {
    const other = await makeAssessment({
      offeringId: new Types.ObjectId(w.offeringId),
      mode: 'assignment',
      maxMarks: 5,
    });
    const started = await startAttempt(
      call(token, '', json({ agree: true })),
      params({ assessmentId: String(other._id) }),
    );
    const { submissionId } = (await started.json()) as { submissionId: string };
    const body = {
      purpose: 'submission',
      contextId: submissionId,
      fileName: 'answer.pdf',
      contentType: 'application/pdf',
      size: 1000,
    };
    const res = await upload(call(token, '', json(body)));
    expect(await res.json()).toMatchObject({
      method: 'PUT',
      key: expect.stringContaining(`submission/${String(other._id)}/`),
    });
    expect((await upload(call(w.outsiderToken, '', json(body)))).status).toBe(404);
  });
});

describe('notifications (M16e)', () => {
  it('lists, counts and marks them read, the student’s own only', async () => {
    const list = await (await notifications(call(token, '/n'))).json();
    expect(list.total).toBe(2);
    expect(await (await unread(call(token))).json()).toEqual({ count: 2 });
    const first = list.items[0].id as string;
    expect((await readOne(call(w.outsiderToken, '', { method: 'POST' }), params({ id: first }))).status).toBe(404);
    expect((await readOne(call(token, '', { method: 'POST' }), params({ id: first }))).status).toBe(204);
    expect(await (await unread(call(token))).json()).toEqual({ count: 1 });
    expect((await readAll(call(token, '', { method: 'POST' }))).status).toBe(204);
    expect(await (await unread(call(token))).json()).toEqual({ count: 0 });
  });
});
