import 'server-only';
import { notFound } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import { writeAudit } from '@/lib/audit';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { requireViewer, type Viewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { githubConfigured } from '@/lib/integrations/github';
import { Batch } from '@/lib/models/batch';
import { Course } from '@/lib/models/course';
import { Department } from '@/lib/models/department';
import { Enrollment } from '@/lib/models/enrollment';
import { Offering } from '@/lib/models/offering';
import { Program } from '@/lib/models/program';
import { School } from '@/lib/models/school';
import { User } from '@/lib/models/user';
import { pageSize, ROLES, type Role } from '@/lib/schemas/common';

type Status = 'invited' | 'active' | 'disabled';

export type UserRow = {
  id: string;
  name: string;
  email: string;
  roles: Role[];
  status: Status;
  identifier: string | null;
};

// An address is looked up exactly; anything else goes through the text index (name, email, roll number).
export type UserStats = { total: number; students: number; staff: number; invited: number };

// The tiles above the user list. Each count is served by the { roles, status } index.
export async function getUserStats(): Promise<UserStats> {
  await requireViewer(['admin', 'support']);
  await db();
  const [total, students, staff, invited] = await Promise.all([
    User.estimatedDocumentCount(),
    User.countDocuments({ roles: 'student' }),
    User.countDocuments({ roles: { $in: ['faculty', 'hod'] } }),
    User.countDocuments({ roles: { $in: ROLES }, status: 'invited' }),
  ]);
  return { total, students, staff, invited };
}

export async function listUsers(
  page: number,
  filters: { q?: string; role?: Role; status?: Status },
): Promise<{ rows: UserRow[]; total: number }> {
  await requireViewer(['admin', 'support']);
  await db();
  const q = filters.q?.trim();
  const filter = {
    ...(q ? (q.includes('@') ? { email: q.toLowerCase() } : { $text: { $search: q } }) : {}),
    ...(filters.role ? { roles: filters.role } : {}),
    ...(filters.status ? { status: filters.status } : {}),
  };
  const [docs, total] = await Promise.all([
    User.find(filter, { name: 1, email: 1, roles: 1, status: 1, rollNo: 1, employeeId: 1 })
      // A word search lists the closest matches first (text score); otherwise the usual order.
      .sort('$text' in filter ? { score: { $meta: 'textScore' }, _id: -1 } : { _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    Object.keys(filter).length > 0 ? User.countDocuments(filter) : User.estimatedDocumentCount(),
  ]);
  return {
    rows: docs.map((u) => ({
      id: String(u._id),
      name: u.name,
      email: u.email,
      roles: u.roles,
      status: u.status,
      identifier: u.rollNo ?? u.employeeId ?? null,
    })),
    total,
  };
}

export type UserDetail = UserRow & {
  rollNo: string | null;
  employeeId: string | null;
  department: string | null;
  // M14 (ROL-01): a dean's school.
  schoolId: string | null;
  school: string | null;
  program: string | null;
  batch: string | null;
  section: string | null;
  lastLoginAt: Date | null;
  enrollments: { offeringId: string; title: string; status: 'active' | 'dropped' }[];
};

export async function getUserDetail(id: string): Promise<UserDetail> {
  await requireViewer(['admin', 'support']);
  if (!isValidObjectId(id)) notFound();
  await db();
  const user = await User.findById(id).lean();
  if (!user) notFound();
  const [department, school, program, batch, enrollments] = await Promise.all([
    user.departmentId ? Department.findById(user.departmentId, { name: 1 }).lean() : null,
    user.schoolId ? School.findById(user.schoolId, { name: 1 }).lean() : null,
    user.programId ? Program.findById(user.programId, { code: 1, name: 1 }).lean() : null,
    user.batchId ? Batch.findById(user.batchId, { name: 1 }).lean() : null,
    user.roles.includes('student')
      ? Enrollment.find({ studentId: user._id }, { offeringId: 1, status: 1 }).sort({ _id: -1 }).limit(50).lean()
      : [],
  ]);
  const offerings = await Offering.find({ _id: { $in: enrollments.map((e) => e.offeringId) } }, { courseId: 1 }).lean();
  const courses = await Course.find({ _id: { $in: offerings.map((o) => o.courseId) } }, { code: 1, title: 1 }).lean();
  const titleOf = new Map(courses.map((c) => [String(c._id), `${c.code} · ${c.title}`]));
  const courseOf = new Map(offerings.map((o) => [String(o._id), String(o.courseId)]));
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    roles: user.roles,
    status: user.status,
    identifier: user.rollNo ?? user.employeeId ?? null,
    rollNo: user.rollNo ?? null,
    employeeId: user.employeeId ?? null,
    department: department?.name ?? null,
    schoolId: user.schoolId ? String(user.schoolId) : null,
    school: school?.name ?? null,
    program: program ? `${program.code} · ${program.name}` : null,
    batch: batch?.name ?? null,
    section: user.section ?? null,
    lastLoginAt: user.lastLoginAt ?? null,
    enrollments: enrollments.map((e) => ({
      offeringId: String(e.offeringId),
      title: titleOf.get(courseOf.get(String(e.offeringId)) ?? '') ?? '—',
      status: e.status,
    })),
  };
}

export type UserFormOptions = {
  departments: { id: string; label: string }[];
  schools: { id: string; label: string }[];
  batches: { id: string; label: string; sections: string[] }[];
};

export async function getUserFormOptions(): Promise<UserFormOptions> {
  await requireViewer(['admin']);
  await db();
  const [departments, schools, batches] = await Promise.all([
    Department.find({}, { code: 1, name: 1 }).sort({ code: 1 }).limit(200).lean(),
    School.find({ status: 'active' }, { code: 1, name: 1 }).sort({ code: 1 }).limit(100).lean(),
    Batch.find({ status: 'active' }, { programId: 1, name: 1, sections: 1 }).sort({ startYear: -1 }).limit(300).lean(),
  ]);
  const programs = await Program.find({ _id: { $in: batches.map((b) => b.programId) } }, { code: 1 }).lean();
  const codeOf = new Map(programs.map((p) => [String(p._id), p.code]));
  return {
    departments: departments.map((d) => ({ id: String(d._id), label: `${d.code} · ${d.name}` })),
    schools: schools.map((sc) => ({ id: String(sc._id), label: `${sc.code} · ${sc.name}` })),
    batches: batches.map((b) => ({
      id: String(b._id),
      label: `${codeOf.get(String(b.programId)) ?? '—'} · ${b.name}`,
      sections: b.sections,
    })),
  };
}

export type GithubLink = { ready: boolean; login: string | null; linkedAt: Date | null };

// M07 T4 (P5): the viewer's linked GitHub account, by which their commits in a project repository count as theirs.
export async function getGithubLink(): Promise<GithubLink> {
  const viewer = await requireViewer();
  await db();
  const user = await User.findById(viewer.id, { github: 1 }).lean();
  return { ready: githubConfigured(), login: user?.github?.login ?? null, linkedAt: user?.github?.linkedAt ?? null };
}

// The account's own writes, from the Profile page and (M16, MOB-01) the mobile app. Callers pass the signed-in
// viewer; each returns what the caller needs to keep this device signed in.

// Ends every other session; the new sessionVersion lets the caller re-sign this one.
export async function changeOwnPassword(viewer: Viewer, current: string, password: string): Promise<number> {
  if (password.toLowerCase() === viewer.email) {
    throw new AppError('VALIDATION', 'Your password must not be your email address.');
  }
  await db();
  const user = await User.findById(viewer.id, { passwordHash: 1 }).lean();
  if (!user?.passwordHash || !(await verifyPassword(user.passwordHash, current))) {
    throw new AppError('VALIDATION', 'Your current password is incorrect.');
  }
  const updated = await User.findByIdAndUpdate(
    viewer.id,
    { $set: { passwordHash: await hashPassword(password) }, $inc: { sessionVersion: 1 } },
    { projection: { sessionVersion: 1 }, returnDocument: 'after' },
  ).lean();
  if (!updated) throw new AppError('NOT_FOUND', 'Your account no longer exists.');
  await writeAudit({ actorId: viewer.id, action: 'user.password_changed', entity: 'user', entityId: viewer.id });
  return updated.sessionVersion;
}

export async function revokeOwnSessions(viewer: Viewer): Promise<void> {
  await db();
  await User.updateOne({ _id: viewer.id }, { $inc: { sessionVersion: 1 } });
  await writeAudit({ actorId: viewer.id, action: 'user.sessions_revoked', entity: 'user', entityId: viewer.id });
}

export async function unlinkOwnGithub(viewer: Viewer): Promise<void> {
  await db();
  const user = await User.findByIdAndUpdate(viewer.id, { $unset: { github: 1 } }, { projection: { github: 1 } }).lean();
  if (user?.github) {
    await writeAudit({
      actorId: viewer.id,
      action: 'user.github_unlinked',
      entity: 'user',
      entityId: viewer.id,
      before: { login: user.github.login },
    });
  }
}
