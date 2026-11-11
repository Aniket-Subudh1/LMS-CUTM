# M14 · Roles: deans, heads who manage their department, teaching assistants

| | |
|---|---|
| Depends on | M12, M13 |
| Requirements | ROL-01, ROL-02, ROL-03, ROL-04, ROL-05 (new, 01 §7) |
| Release | after R1 |
| Packages added | — |
| Env vars added | — |
| Collections | `schools` (new); `departments`, `users`, `offerings` (changed) |
| Components introduced | — |

## Goal

Owner request, 12 Nov 2026: the LMS should "support multiple roles like HoD", made with two kinds of course in mind (the second kind, open courses, is M15). The owner picked four changes:
- a **dean** over a school;
- a **head of department who manages** the department, not only watches it;
- a **teaching assistant** per class;
- a **learner** (an outside person; M15, with self sign-up).

Research basis:
- Universities give department heads limited admin scoped to their area (decentralised oversight).
- Deans and chairs get easier access to courses for observation and data.
- LMSs model TAs as a course-level subset of the instructor role: they grade and run the class, but do not own the course's set-up.

## Decisions (Aniket, 12 Nov 2026, from the plan he approved)

1. **Schools group departments.** A school has a code and a name. A department may belong to one school (optional, so nothing breaks before an admin sets them). A dean is a user with the `dean` role and a `schoolId`.
2. **A dean oversees** every offering of every department in the school, exactly as a HoD oversees their department: read-only inside a class, plus the Reports (internal marks, attainment, engagement) narrowed to the school, with a department picker.
3. **A HoD manages the department.** On Offerings, a HoD sees and creates offerings for the programmes of their own department, changes their teachers and assistants, and opens or closes them. Locking and unlocking marks, exams and every setting stay admin-only. Inside a class a HoD still only oversees (does not teach unless listed).
4. **Teaching assistants are per offering** (`assistantIds`, at most 10), chosen from faculty accounts (Q-62).
   - A TA can do the class's day-to-day work: lessons and modules, live classes and attendance, assessments (build, run, grade), projects and reviews, the question bank.
   - A TA cannot do any of the following: change enrolments, change the TAs, publish or edit the course plan, enter rubric marks, publish results or change how an assessment counts toward marks, change the cover.
   - Every one of these limits is enforced in the action, not by hiding a button.
5. **Unlocking marks stays admin-only** with a reason (ROL-05, unchanged rule).

## Before you start

Read 01 §5, 02 §7, 05 §3.1, §3.2, §3.8, 09 §2 and §3, and `lib/auth/access.ts`.

## Tasks

| # | Task | Commit |
|---|---|---|
| T1 | `schools` model and schema; `departments.schoolId`; `users.schoolId`; `dean` in `ASSIGNABLE_ROLES`; `Viewer.schoolId` | M14a |
| T2 | `lib/auth/access.ts`: `overseenDepartments`, `departmentScope`; `offeringAccess` oversees through them; every HoD department check moves to them (workspace lists, Home, live, meetings, files, reports) | M14a |
| T3 | Admin: schools on the Departments page, a department's school, a dean's school on users (a dean needs a school, as a HoD needs a department) | M14a |
| T4 | HoD on Offerings: list, create, teachers, status, delete, scoped to their department; nav item | M14a |
| T5 | Integration tests for T2–T4 | M14a |
| T6 | `offerings.assistantIds`; `assist` access; `requireInstructor`; switch the allowed call sites; `setOfferingAssistants`; People tab card; tests | M14b |
| T7 | Docs: 01 §5 and §7, 05, 06, 08, 09 §2 and §3, PROGRESS | M14a and M14b |

## Validation checklist (human)

- [ ] An admin creates a school, puts two departments in it, and makes a user a dean of it. The dean sees both departments' classes under My courses, can open them read-only, and sees Reports with a department picker that lists only those two.
- [ ] A HoD opens Offerings, sees only their department's offerings and programmes, creates an offering, changes its teachers, and cannot pick another department's programme.
- [ ] A HoD cannot lock or unlock marks, open Settings or Users.
- [ ] A teacher adds a faculty member as a TA on the People tab. The TA sees the class under My courses, can add a lesson and grade a hand-in, and is refused on the course plan, enrolments, rubric marks and publishing results.
