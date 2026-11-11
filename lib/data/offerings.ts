import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { notFound } from 'next/navigation';
import { requireViewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { formatCredits } from '@/lib/domain/catalog';
import { Batch } from '@/lib/models/batch';
import { Course } from '@/lib/models/course';
import { CurriculumEntry } from '@/lib/models/curriculum-entry';
import { Enrollment } from '@/lib/models/enrollment';
import { Offering } from '@/lib/models/offering';
import { Program } from '@/lib/models/program';
import { Term } from '@/lib/models/term';
import { User } from '@/lib/models/user';
import { pageSize } from '@/lib/schemas/common';
import { OFFERING_NEEDS, type OFFERING_STATUSES, type OfferingNeed } from '@/lib/schemas/structure';
import { isValidObjectId, Types, type PipelineStage } from 'mongoose';

type Option = { id: string; label: string };

export type CourseOption = Option & { basket: string | null; project: boolean };

// The courses a programme lists, for the New offering dialog (grouped by basket there).
async function readCurriculumOptions(programId: string): Promise<CourseOption[]> {
  'use cache';
  cacheLife('minutes');
  cacheTag('catalog');
  await db();
  const entries = await CurriculumEntry.find({ programId }, { courseId: 1, basket: 1 }).limit(1000).lean();
  const basketOf = new Map(entries.map((e) => [String(e.courseId), e.basket ?? null]));
  const courses = await Course.find(
    { _id: { $in: entries.map((e) => e.courseId) }, status: { $ne: 'archived' } },
    { code: 1, title: 1, credits: 1 },
  )
    .sort({ code: 1 })
    .lean();
  return courses.map((c) => ({
    id: String(c._id),
    label: `${c.code} · ${c.title} · ${formatCredits(c.credits)}`,
    basket: basketOf.get(String(c._id)) ?? null,
    project: c.credits.project > 0,
  }));
}

// M14 (ROL-02): the department whose offerings the viewer sets up — null for an admin (every department).
async function managedDepartment() {
  const viewer = await requireViewer(['admin', 'hod']);
  if (viewer.roles.includes('admin')) return null;
  if (!viewer.departmentId) notFound();
  return new Types.ObjectId(viewer.departmentId);
}

export async function listCurriculumForSelect(programId: string): Promise<CourseOption[]> {
  const department = await managedDepartment();
  if (department) {
    await db();
    if (!isValidObjectId(programId) || !(await Program.exists({ _id: programId, departmentId: department }))) return [];
  }
  return readCurriculumOptions(programId);
}

export type BatchOption = Option & {
  programId: string;
  programme: string;
  departmentId: string | null;
  sections: string[];
};

// Active batches of every programme, for the first step of the New offering dialog.
export async function listBatchesForSelect(): Promise<BatchOption[]> {
  const department = await managedDepartment();
  await db();
  const own = department ? await Program.find({ departmentId: department }, { _id: 1 }).limit(200).lean() : null;
  const docs = await Batch.find(
    { status: 'active', ...(own ? { programId: { $in: own.map((p) => p._id) } } : {}) },
    { programId: 1, name: 1, startYear: 1, sections: 1 },
  )
    .sort({ programId: 1, startYear: -1 })
    .limit(500)
    .lean();
  const programs = await Program.find(
    { _id: { $in: docs.map((b) => b.programId) } },
    { code: 1, name: 1, departmentId: 1 },
  ).lean();
  const byId = new Map(programs.map((p) => [String(p._id), p]));
  return docs.map((b) => {
    const program = byId.get(String(b.programId));
    return {
      id: String(b._id),
      label: b.name.includes(String(b.startYear)) ? `${b.name} intake` : `${b.name} (${b.startYear} intake)`,
      programId: String(b.programId),
      programme: program ? `${program.code} · ${program.name}` : '—',
      departmentId: program?.departmentId ? String(program.departmentId) : null,
      sections: b.sections,
    };
  });
}

export async function listTermsForSelect(): Promise<(Option & { current: boolean })[]> {
  await managedDepartment();
  await db();
  const docs = await Term.find({}, { code: 1, name: 1, status: 1 }).sort({ code: -1 }).limit(100).lean();
  return docs.map((t) => ({
    id: String(t._id),
    label: `${t.code} · ${t.name}${t.status === 'current' ? ' (current)' : ''}`,
    current: t.status === 'current',
  }));
}

// The faculty of a department, ticked by name in the offering dialogs (A department has at most a few hundred).
export async function listDepartmentFaculty(departmentId: string | null): Promise<Option[]> {
  const department = await managedDepartment();
  if (!departmentId || (department && !department.equals(departmentId))) return [];
  await db();
  const docs = await User.find({ departmentId, roles: 'faculty', status: { $ne: 'disabled' } }, { name: 1, email: 1 })
    .sort({ name: 1 })
    .limit(200)
    .lean();
  return docs.map((u) => ({ id: String(u._id), label: u.name }));
}

export type OfferingRow = {
  id: string;
  title: string;
  termCode: string;
  status: (typeof OFFERING_STATUSES)[number];
  faculty: { id: string; name: string; email: string }[];
  students: number;
  // M06: a credit offering whose marks are not locked, so an admin may refresh its evaluation policy.
  refreshable: boolean;
};

export type OfferingFilter = {
  q?: string;
  termId?: string;
  departmentId?: string;
  status?: (typeof OFFERING_STATUSES)[number];
  need?: OfferingNeed;
};

// Each offering's first gap as `need`: still a draft, no teacher, no active student, no published course plan, else
// ready. One indexed look-up per offering ({ offeringId, status }), stopping at the first student.
const needStages = (): PipelineStage[] => [
  {
    $lookup: {
      from: Enrollment.collection.name,
      localField: '_id',
      foreignField: 'offeringId',
      pipeline: [{ $match: { status: 'active' } }, { $limit: 1 }, { $project: { _id: 1 } }],
      as: 'anyStudent',
    },
  },
  {
    $addFields: {
      need: {
        $switch: {
          branches: [
            { case: { $eq: ['$status', 'draft'] }, then: 'draft' },
            { case: { $eq: [{ $size: '$facultyIds' }, 0] }, then: 'no_teacher' },
            { case: { $eq: [{ $size: '$anyStudent' }, 0] }, then: 'no_students' },
            { case: { $eq: [{ $ifNull: ['$plan.publishedAt', null] }, null] }, then: 'no_plan' },
          ],
          default: 'ready',
        },
      },
    },
  },
];

export type OfferingNeeds = {
  counts: Record<OfferingNeed, number>;
  // The first few still missing something, the earliest gap first (admin Home's "Needs setting up").
  gaps: { id: string; title: string; need: Exclude<OfferingNeed, 'ready'> }[];
};

const GAPS_SHOWN = 5;

// Admin Home: a term's offerings counted by their first gap, and the first few that are not ready.
export async function offeringNeeds(termId: Types.ObjectId): Promise<OfferingNeeds> {
  await requireViewer(['admin']);
  await db();
  const [result] = await Offering.aggregate<{
    counts: { _id: OfferingNeed; n: number }[];
    gaps: { _id: Types.ObjectId; title: string; need: OfferingNeed; rank: number }[];
  }>([
    { $match: { termId } },
    ...needStages(),
    {
      $facet: {
        counts: [{ $group: { _id: '$need', n: { $sum: 1 } } }],
        gaps: [
          { $match: { need: { $ne: 'ready' } } },
          { $addFields: { rank: { $indexOfArray: [[...OFFERING_NEEDS], '$need'] } } },
          { $sort: { rank: 1, title: 1 } },
          { $limit: GAPS_SHOWN },
          { $project: { title: 1, need: 1, rank: 1 } },
        ],
      },
    },
  ]);
  const count = (need: OfferingNeed) => result?.counts.find((r) => r._id === need)?.n ?? 0;
  return {
    counts: {
      draft: count('draft'),
      no_teacher: count('no_teacher'),
      no_students: count('no_students'),
      no_plan: count('no_plan'),
      ready: count('ready'),
    },
    gaps: (result?.gaps ?? []).flatMap((g) =>
      g.need === 'ready' ? [] : [{ id: String(g._id), title: g.title, need: g.need }],
    ),
  };
}

export type OfferingStats = { total: number; active: number; draft: number; completed: number };

// The tiles above the admin offering list, each a count on the { status, _id } index.
export async function getOfferingStats(): Promise<OfferingStats> {
  const department = await managedDepartment();
  await db();
  const own = department ? { departmentId: department } : {};
  const [total, active, draft, completed] = await Promise.all([
    department ? Offering.countDocuments(own) : Offering.estimatedDocumentCount(),
    Offering.countDocuments({ ...own, status: 'active' }),
    Offering.countDocuments({ ...own, status: 'draft' }),
    Offering.countDocuments({ ...own, status: 'completed' }),
  ]);
  return { total, active, draft, completed };
}

export async function listOfferings(
  page: number,
  filters: OfferingFilter,
): Promise<{ rows: OfferingRow[]; total: number }> {
  const department = await managedDepartment();
  await db();
  const q = filters.q?.trim();
  const filter = {
    ...(q ? { $text: { $search: q } } : {}),
    // ObjectIds, not strings: an aggregate's $match is not cast as find's filter is.
    ...(filters.termId ? { termId: new Types.ObjectId(filters.termId) } : {}),
    // M14 (ROL-02): a head of department sees only their department's offerings, whatever the URL asks for.
    ...(department
      ? { departmentId: department }
      : filters.departmentId
        ? { departmentId: new Types.ObjectId(filters.departmentId) }
        : {}),
    ...(filters.status ? { status: filters.status } : {}),
  };
  const projection = { title: 1, termId: 1, status: 1, facultyIds: 1, category: 1, lockedAt: 1 } as const;
  // A word search lists the closest matches first (text score); otherwise the usual order.
  const sort: Record<string, -1 | { $meta: 'textScore' }> =
    '$text' in filter ? { score: { $meta: 'textScore' }, _id: -1 } : { _id: -1 };
  const [docs, total] = filters.need
    ? await Promise.all([
        Offering.aggregate<{
          _id: Types.ObjectId;
          title: string;
          termId: Types.ObjectId;
          status: (typeof OFFERING_STATUSES)[number];
          facultyIds: Types.ObjectId[];
          category: 'ugc' | 'skill';
          lockedAt?: Date | null;
        }>([
          { $match: filter },
          ...needStages(),
          { $match: { need: filters.need } },
          { $sort: sort },
          { $skip: (page - 1) * pageSize },
          { $limit: pageSize },
          { $project: projection },
        ]),
        Offering.aggregate<{ n: number }>([
          { $match: filter },
          ...needStages(),
          { $match: { need: filters.need } },
          { $count: 'n' },
        ]).then((rows) => rows[0]?.n ?? 0),
      ])
    : await Promise.all([
        Offering.find(filter, projection)
          .sort(sort)
          .skip((page - 1) * pageSize)
          .limit(pageSize)
          .lean(),
        Offering.countDocuments(filter),
      ]);
  const [terms, faculty, counts] = await Promise.all([
    Term.find({ _id: { $in: docs.map((o) => o.termId) } }, { code: 1 }).lean(),
    User.find({ _id: { $in: docs.flatMap((o) => o.facultyIds) } }, { name: 1, email: 1 }).lean(),
    Enrollment.aggregate<{ _id: unknown; n: number }>([
      { $match: { offeringId: { $in: docs.map((o) => o._id) }, status: 'active' } },
      { $group: { _id: '$offeringId', n: { $sum: 1 } } },
    ]),
  ]);
  const termCodes = new Map(terms.map((t) => [String(t._id), t.code]));
  const people = new Map(faculty.map((f) => [String(f._id), { id: String(f._id), name: f.name, email: f.email }]));
  const students = new Map(counts.map((c) => [String(c._id), c.n]));
  return {
    rows: docs.map((o) => ({
      id: String(o._id),
      title: o.title,
      termCode: termCodes.get(String(o.termId)) ?? '—',
      status: o.status,
      faculty: o.facultyIds.flatMap((id) => people.get(String(id)) ?? []),
      students: students.get(String(o._id)) ?? 0,
      // Refreshing the evaluation policy stays an admin's (M14).
      refreshable: department === null && o.category === 'ugc' && !o.lockedAt,
    })),
    total,
  };
}

// 05 §3.8: while an offering's marks are locked, nothing may change a score, the state of results, an enrolment, the
// evaluation copy or what feeds the internal marks. A standalone test has no offering and no lock.
export async function assertUnlocked(offeringId: Types.ObjectId | string | null | undefined): Promise<void> {
  if (!offeringId) return;
  await db();
  const offering = await Offering.findById(offeringId, { lockedAt: 1 }).lean();
  if (!offering) throw new AppError('NOT_FOUND', 'Course offering not found.');
  if (offering.lockedAt) throw new AppError('LOCKED', 'Marks for this course are locked.');
}
