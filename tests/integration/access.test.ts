import type { Types } from 'mongoose';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assessmentAccess,
  departmentScope,
  managesDepartment,
  offeringAccess,
  requireInstructor,
  requireTeach,
} from '@/lib/auth/access';
import { db } from '@/lib/db';
import { Department } from '@/lib/models/department';
import { Offering } from '@/lib/models/offering';
import { School } from '@/lib/models/school';
import { enroll, makeAssessment, makeOffering, makeUser, newId, viewerOf } from '../factories';

const NOT_FOUND = 'NEXT_HTTP_ERROR_FALLBACK;404';

beforeAll(async () => {
  await db();
});

describe('offeringAccess', () => {
  it('lets an admin oversee any offering', async () => {
    const admin = viewerOf(await makeUser({ roles: ['admin'] }));
    const offering = await makeOffering();
    expect(await offeringAccess(admin, String(offering._id))).toBe('oversee');
  });

  it('lets a listed faculty member teach', async () => {
    const faculty = await makeUser({ roles: ['faculty'] });
    const offering = await makeOffering({ facultyIds: [faculty._id] });
    expect(await offeringAccess(viewerOf(faculty), String(offering._id))).toBe('teach');
    const other = viewerOf(await makeUser({ roles: ['faculty'] }));
    await expect(offeringAccess(other, String(offering._id))).rejects.toThrow(NOT_FOUND);
  });

  it('lets the HoD of the offering department oversee and hides other departments', async () => {
    const departmentId = newId();
    const hod = viewerOf(await makeUser({ roles: ['faculty', 'hod'], departmentId }));
    const own = await makeOffering({ departmentId });
    const foreign = await makeOffering();
    expect(await offeringAccess(hod, String(own._id))).toBe('oversee');
    await expect(offeringAccess(hod, String(foreign._id))).rejects.toThrow(NOT_FOUND);
  });

  it('lets an enrolled student learn from an active or completed offering', async () => {
    const student = await makeUser();
    for (const status of ['active', 'completed'] as const) {
      const offering = await makeOffering({ status });
      await enroll(offering._id, student._id);
      expect(await offeringAccess(viewerOf(student), String(offering._id))).toBe('learn');
    }
  });

  it('hides the offering from a dropped, an unenrolled and a draft-offering student', async () => {
    const student = await makeUser();
    const viewer = viewerOf(student);
    const dropped = await makeOffering();
    await enroll(dropped._id, student._id, 'dropped');
    const draft = await makeOffering({ status: 'draft' });
    await enroll(draft._id, student._id);
    const unenrolled = await makeOffering();
    for (const offering of [dropped, draft, unenrolled]) {
      await expect(offeringAccess(viewer, String(offering._id))).rejects.toThrow(NOT_FOUND);
    }
  });

  it('answers 404 for an invalid or unknown id', async () => {
    const admin = viewerOf(await makeUser({ roles: ['admin'] }));
    await expect(offeringAccess(admin, 'not-an-id')).rejects.toThrow(NOT_FOUND);
    await expect(offeringAccess(admin, String(newId()))).rejects.toThrow(NOT_FOUND);
  });
});

describe('requireTeach', () => {
  it('allows faculty of the offering and admins, and refuses HoD and students', async () => {
    const departmentId = newId();
    const faculty = await makeUser({ roles: ['faculty'] });
    const hod = viewerOf(await makeUser({ roles: ['faculty', 'hod'], departmentId }));
    const student = await makeUser();
    const offering = await makeOffering({ departmentId, facultyIds: [faculty._id] });
    await enroll(offering._id, student._id);
    const id = String(offering._id);

    await expect(requireTeach(viewerOf(faculty), id)).resolves.toBeUndefined();
    await expect(requireTeach(viewerOf(await makeUser({ roles: ['admin'] })), id)).resolves.toBeUndefined();
    await expect(requireTeach(hod, id)).rejects.toThrow(NOT_FOUND);
    await expect(requireTeach(viewerOf(student), id)).rejects.toThrow(NOT_FOUND);
  });
});

// M14 (ROL-01 – ROL-03): a dean oversees every department of the school; a head of department manages their own.
describe('deans and heads of department (M14)', () => {
  async function school() {
    const n = newId().toHexString().slice(-6);
    const sc = await School.create({ code: `S${n}`, name: `School ${n}` });
    const [a, b] = await Promise.all([
      Department.create({ code: `A${n}`, name: 'A', schoolId: sc._id }),
      Department.create({ code: `B${n}`, name: 'B', schoolId: sc._id }),
    ]);
    const outside = await Department.create({ code: `C${n}`, name: 'C' });
    return { sc, a, b, outside };
  }

  it('lets a dean oversee the offerings of every department in the school, and no other', async () => {
    const { sc, a, b, outside } = await school();
    const dean = viewerOf(await makeUser({ roles: ['dean'], schoolId: sc._id }));
    for (const department of [a, b]) {
      const offering = await makeOffering({ departmentId: department._id });
      expect(await offeringAccess(dean, String(offering._id))).toBe('oversee');
    }
    const foreign = await makeOffering({ departmentId: outside._id });
    await expect(offeringAccess(dean, String(foreign._id))).rejects.toThrow(NOT_FOUND);
    // A dean without a school oversees nothing.
    const lost = viewerOf(await makeUser({ roles: ['dean'] }));
    const offering = await makeOffering({ departmentId: a._id });
    await expect(offeringAccess(lost, String(offering._id))).rejects.toThrow(NOT_FOUND);
  });

  it('scopes reports: all for an admin, the school for a dean, one department for a head of department', async () => {
    const { sc, a, b } = await school();
    const admin = viewerOf(await makeUser({ roles: ['admin'] }));
    expect(await departmentScope(admin, undefined)).toMatchObject({ scope: 'all', departmentId: null, filter: {} });
    expect(await departmentScope(admin, String(a._id))).toMatchObject({ filter: { departmentId: a._id } });

    const dean = viewerOf(await makeUser({ roles: ['dean'], schoolId: sc._id }));
    const whole = await departmentScope(dean, undefined);
    expect(whole.scope).toBe('school');
    expect(whole.departments.map((d) => d.id).sort()).toEqual([String(a._id), String(b._id)].sort());
    expect(whole.filter?.departmentId).toEqual({ $in: expect.arrayContaining([a._id, b._id]) });
    // A department outside the school cannot be picked: the dean gets the whole school instead.
    const picked = await departmentScope(dean, String(newId()));
    expect(picked.departmentId).toBeNull();
    expect((await departmentScope(dean, String(b._id))).filter).toEqual({ departmentId: b._id });

    const hod = viewerOf(await makeUser({ roles: ['faculty', 'hod'], departmentId: a._id }));
    expect(await departmentScope(hod, String(b._id))).toMatchObject({
      scope: 'department',
      departments: [],
      departmentId: a._id,
      filter: { departmentId: a._id },
    });
    const none = viewerOf(await makeUser({ roles: ['hod'] }));
    expect((await departmentScope(none, undefined)).filter).toBeNull();
  });

  it('lets admins manage any department and a head of department only their own', async () => {
    const own = newId();
    const admin = viewerOf(await makeUser({ roles: ['admin'] }));
    const hod = viewerOf(await makeUser({ roles: ['faculty', 'hod'], departmentId: own }));
    const dean = viewerOf(await makeUser({ roles: ['dean'], schoolId: newId() }));
    expect(managesDepartment(admin, newId())).toBe(true);
    expect(managesDepartment(hod, own)).toBe(true);
    expect(managesDepartment(hod, String(own))).toBe(true);
    expect(managesDepartment(hod, newId())).toBe(false);
    expect(managesDepartment(hod, null)).toBe(false);
    expect(managesDepartment(dean, own)).toBe(false);
  });
});

// M14 (ROL-04): a teaching assistant does the class's day-to-day work, not its set-up or marks release.
describe('teaching assistants (M14)', () => {
  it('gives a listed assistant `assist`: instructor checks pass, teacher checks refuse', async () => {
    const ta = await makeUser({ roles: ['faculty'] });
    const offering = await makeOffering({ assistantIds: [ta._id] });
    const viewer = viewerOf(ta);
    expect(await offeringAccess(viewer, String(offering._id))).toBe('assist');
    await expect(requireInstructor(viewer, String(offering._id))).resolves.toBeUndefined();
    await expect(requireTeach(viewer, String(offering._id))).rejects.toThrow(NOT_FOUND);
    const other = await makeOffering();
    await expect(offeringAccess(viewer, String(other._id))).rejects.toThrow(NOT_FOUND);
  });

  it('keeps requireTeach for teachers and admins, and refuses an overseeing head of department', async () => {
    const departmentId = newId();
    const teacher = await makeUser({ roles: ['faculty'] });
    const offering = await makeOffering({ facultyIds: [teacher._id], departmentId });
    await expect(requireTeach(viewerOf(teacher), String(offering._id))).resolves.toBeUndefined();
    await expect(
      requireTeach(viewerOf(await makeUser({ roles: ['admin'] })), String(offering._id)),
    ).resolves.toBeUndefined();
    const hod = viewerOf(await makeUser({ roles: ['faculty', 'hod'], departmentId }));
    await expect(requireTeach(hod, String(offering._id))).rejects.toThrow(NOT_FOUND);
    await expect(requireInstructor(hod, String(offering._id))).rejects.toThrow(NOT_FOUND);
  });

  it('lets an assistant manage the class’s assessments', async () => {
    const ta = await makeUser({ roles: ['faculty'] });
    const offering = await makeOffering({ assistantIds: [ta._id] });
    const assessment = await makeAssessment({ offeringId: offering._id });
    expect(await assessmentAccess(viewerOf(ta), String(assessment._id))).toMatchObject({ access: 'manage' });
  });

  it('reads an offering made before M14, with no assistantIds, without failing', async () => {
    const teacher = await makeUser({ roles: ['faculty'] });
    const offering = await makeOffering({ facultyIds: [teacher._id] });
    await mongooseUnset(offering._id);
    const stranger = viewerOf(await makeUser({ roles: ['faculty'] }));
    await expect(offeringAccess(stranger, String(offering._id))).rejects.toThrow(NOT_FOUND);
    expect(await offeringAccess(viewerOf(teacher), String(offering._id))).toBe('teach');
  });
});

async function mongooseUnset(id: Types.ObjectId) {
  await Offering.collection.updateOne({ _id: id }, { $unset: { assistantIds: 1 } });
}
