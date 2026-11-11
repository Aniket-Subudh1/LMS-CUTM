import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { isValidObjectId, Types } from 'mongoose';
import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { Assessment } from '@/lib/models/assessment';
import { Course } from '@/lib/models/course';
import { Department } from '@/lib/models/department';
import { Enrollment } from '@/lib/models/enrollment';
import { LiveSession } from '@/lib/models/live-session';
import { Offering } from '@/lib/models/offering';
import { TestGrant } from '@/lib/models/test-grant';
import type { Viewer } from '@/lib/auth/session';

// `assist` (M14, ROL-04): a teaching assistant listed on the offering.
export type OfferingAccess = 'teach' | 'assist' | 'learn' | 'oversee';

// M14 (ROL-01, ROL-02): the departments whose offerings the viewer oversees — a head of department's own, and every
// department of a dean's school (at most a few dozen, so one bounded read). Admins oversee everything; callers check
// that first.
export const overseenDepartments = cache(async (viewer: Viewer): Promise<Types.ObjectId[]> => {
  const ids = viewer.roles.includes('hod') && viewer.departmentId ? [new Types.ObjectId(viewer.departmentId)] : [];
  if (viewer.roles.includes('dean') && viewer.schoolId) {
    await db();
    const school = await Department.find({ schoolId: viewer.schoolId }, { _id: 1 }).limit(200).lean();
    ids.push(...school.map((d) => d._id));
  }
  return ids;
});

// M14 (ROL-02): admins set up every department's offerings; a head of department their own department's (create,
// teachers, status, delete). Only these Offerings actions use it: inside a class a head of department still oversees.
export function managesDepartment(viewer: Viewer, departmentId: Types.ObjectId | string | null | undefined): boolean {
  if (viewer.roles.includes('admin')) return true;
  return viewer.roles.includes('hod') && viewer.departmentId !== null && String(departmentId) === viewer.departmentId;
}

// M14 (ROL-03): what a report covers. An admin picks any department or none (all); a dean one of the school's or
// none (the whole school); a head of department has their own. `filter` narrows offerings; null means the viewer
// oversees no department, so the report is empty.
export type DepartmentScope = {
  scope: 'all' | 'school' | 'department';
  departments: { id: string; label: string }[];
  departmentId: Types.ObjectId | null;
  filter: { departmentId?: Types.ObjectId | { $in: Types.ObjectId[] } } | null;
};

export async function departmentScope(viewer: Viewer, picked: string | undefined): Promise<DepartmentScope> {
  await db();
  const admin = viewer.roles.includes('admin');
  const dean = !admin && viewer.roles.includes('dean') && viewer.schoolId !== null;
  const overseen = admin ? [] : await overseenDepartments(viewer);
  if (!admin && !dean) {
    const own = overseen.at(0) ?? null;
    return { scope: 'department', departments: [], departmentId: own, filter: own ? { departmentId: own } : null };
  }
  const departments = await Department.find(admin ? {} : { _id: { $in: overseen } }, { code: 1, name: 1 })
    .sort({ code: 1 })
    .limit(200)
    .lean();
  const chosen = departments.find((d) => String(d._id) === picked)?._id ?? null;
  return {
    scope: admin ? 'all' : 'school',
    departments: departments.map((d) => ({ id: String(d._id), label: `${d.code} · ${d.name}` })),
    departmentId: chosen,
    filter: chosen
      ? { departmentId: chosen }
      : admin
        ? {}
        : overseen.length > 0
          ? { departmentId: { $in: overseen } }
          : null,
  };
}

export const offeringAccess = cache(async (viewer: Viewer, offeringId: string): Promise<OfferingAccess> => {
  if (!isValidObjectId(offeringId)) notFound();
  await db();
  const offering = await Offering.findById(offeringId, {
    facultyIds: 1,
    assistantIds: 1,
    departmentId: 1,
    status: 1,
  }).lean();
  if (!offering) notFound();
  if (viewer.roles.includes('admin')) return 'oversee';
  if (offering.facultyIds.some((id) => id.equals(viewer.id))) return 'teach';
  // Offerings created before M14 have no assistantIds (a lean read applies no default).
  if ((offering.assistantIds ?? []).some((id) => id.equals(viewer.id))) return 'assist';
  if ((await overseenDepartments(viewer)).some((id) => id.equals(offering.departmentId))) return 'oversee';
  // 09 §3: students see only active or completed offerings, though they are enrolled while it is still a draft.
  if (
    offering.status !== 'draft' &&
    (await Enrollment.exists({ offeringId, studentId: viewer.id, status: 'active' }))
  ) {
    return 'learn';
  }
  notFound();
});

// Whoever teaches the offering, and admins: the class's set-up and its marks (the course plan, enrolments, rubric
// marks, publishing results, the cover). M14: a teaching assistant is refused here.
export async function requireTeach(viewer: Viewer, offeringId: string): Promise<void> {
  const access = await offeringAccess(viewer, offeringId);
  if (access !== 'teach' && !viewer.roles.includes('admin')) notFound();
}

// M14 (ROL-04): the class's day-to-day work — lessons, live classes and attendance, assessments and grading, projects,
// the question bank — is open to its teaching assistants too.
export const instructs = (viewer: Viewer, access: OfferingAccess): boolean =>
  access === 'teach' || access === 'assist' || viewer.roles.includes('admin');

export async function requireInstructor(viewer: Viewer, offeringId: string): Promise<void> {
  if (!instructs(viewer, await offeringAccess(viewer, offeringId))) notFound();
}

// M03c T4: who may do what in a live session's room, worked out from the session. A class follows its course: whoever
// teaches it and admins host, its students take part, a head of department watches from the class page. A meeting
// follows its people: its hosts host and its members take part; nobody else reaches it, admins included.
export type RoomRole = 'host' | 'participant' | 'watch';
export type RoomAccess = { role: RoomRole; kind: 'class' | 'review' | 'meeting'; offeringId: string | null };

export const roomAccess = cache(async (viewer: Viewer, sessionId: string): Promise<RoomAccess> => {
  if (!isValidObjectId(sessionId)) notFound();
  await db();
  const session = await LiveSession.findById(sessionId, { kind: 1, offeringId: 1, meeting: 1 }).lean();
  if (!session) notFound();
  if (session.kind === 'meeting') {
    const is = (ids: Types.ObjectId[] | undefined) => ids?.some((id) => id.equals(viewer.id)) === true;
    if (is(session.meeting?.hostIds)) return { role: 'host', kind: 'meeting', offeringId: null };
    if (is(session.meeting?.memberIds)) return { role: 'participant', kind: 'meeting', offeringId: null };
    notFound();
  }
  const offeringId = String(session.offeringId);
  const access = await offeringAccess(viewer, offeringId);
  const role = instructs(viewer, access) ? 'host' : access === 'learn' ? 'participant' : 'watch';
  return { role, kind: session.kind, offeringId };
});

export async function requireRoomHost(viewer: Viewer, sessionId: string): Promise<RoomAccess> {
  const access = await roomAccess(viewer, sessionId);
  if (access.role !== 'host') notFound();
  return access;
}

// CRS-07: a catalogue course's content is kept by the admins and by the faculty member who coordinates it.
export async function canEditCourse(viewer: Viewer, courseId: string): Promise<boolean> {
  if (viewer.roles.includes('admin')) return true;
  if (!viewer.roles.includes('faculty') || !isValidObjectId(courseId)) return false;
  await db();
  return Boolean(await Course.exists({ _id: courseId, coordinatorId: viewer.id }));
}

export async function requireCourseEditor(viewer: Viewer, courseId: string): Promise<void> {
  if (!(await canEditCourse(viewer, courseId))) {
    throw new AppError('FORBIDDEN', 'Only the course coordinator and the administrators can change this course.');
  }
}

export type AssessmentAccess = 'manage' | 'oversee' | 'take';

// M04b (TP-02): who may do what with an assessment. A course's assessment follows its offering: whoever teaches it and
// admins manage, a head of department oversees, an enrolled student takes it. A standalone test belongs to its owners
// and the admins, and is taken by those a share link let in (`testGrants`). Takers never see a draft.
export const assessmentAccess = cache(
  async (viewer: Viewer, assessmentId: string): Promise<{ access: AssessmentAccess; offeringId: string | null }> => {
    if (!isValidObjectId(assessmentId)) notFound();
    await db();
    const assessment = await Assessment.findById(assessmentId, { offeringId: 1, ownerIds: 1, status: 1 }).lean();
    if (!assessment) notFound();
    const offeringId = assessment.offeringId ? String(assessment.offeringId) : null;
    let access: AssessmentAccess;
    if (offeringId) {
      const via = await offeringAccess(viewer, offeringId);
      access = instructs(viewer, via) ? 'manage' : via === 'oversee' ? 'oversee' : 'take';
    } else if (viewer.roles.includes('admin') || assessment.ownerIds.some((id) => id.equals(viewer.id))) {
      access = 'manage';
    } else if (await TestGrant.exists({ assessmentId, userId: viewer.id })) {
      access = 'take';
    } else {
      notFound();
    }
    if (access === 'take' && assessment.status === 'draft') notFound();
    return { access, offeringId };
  },
);

export async function requireManage(viewer: Viewer, assessmentId: string) {
  const found = await assessmentAccess(viewer, assessmentId);
  if (found.access !== 'manage') notFound();
  return found;
}

// M04b (TP-05): a question bank. Through an offering it is the course's bank, shared by every offering of the course:
// whoever teaches the offering and admins change it, a head of department reads it. Without one it is the viewer's
// own bank (faculty and admins), for their standalone tests.
export type BankAccess = {
  filter: { courseId: Types.ObjectId } | { ownerId: Types.ObjectId };
  courseId: string | null;
  canEdit: boolean;
};

export async function bankAccess(viewer: Viewer, offeringId: string | undefined): Promise<BankAccess> {
  if (!offeringId) {
    if (!viewer.roles.some((r) => r === 'faculty' || r === 'admin')) notFound();
    return { filter: { ownerId: new Types.ObjectId(viewer.id) }, courseId: null, canEdit: true };
  }
  const access = await offeringAccess(viewer, offeringId);
  if (access === 'learn') notFound();
  const offering = await Offering.findById(offeringId, { courseId: 1 }).lean();
  if (!offering) notFound();
  return {
    filter: { courseId: offering.courseId },
    courseId: String(offering.courseId),
    canEdit: instructs(viewer, access),
  };
}

export async function requireBankEditor(viewer: Viewer, offeringId: string | undefined): Promise<BankAccess> {
  const bank = await bankAccess(viewer, offeringId);
  if (!bank.canEdit) throw new AppError('FORBIDDEN', 'Only the course’s teachers change its question bank.');
  return bank;
}
