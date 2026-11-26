import { getProject, type TaskView } from '@/lib/data/projects';
import { studentRoute } from '@/lib/mobile/route';
import { dayOf } from '@/lib/mobile/shapes';

// M16e (MOB-07, approved by Swagat on 26 Nov 2026): the student's project: GitHub metrics or the task board, and its
// reviews. Review marks are not in the web's project view; a student reads them under Marks (A-243).
const taskOf = (t: TaskView) => ({
  ...t,
  assignee: { id: t.assignee.id, name: t.assignee.name, detail: t.assignee.rollNo },
});

export const GET = studentRoute(async (_session, _request, { offeringId = '', projectId = '' }) => {
  const v = await getProject(offeringId, projectId);
  const p = v.project;
  return Response.json({
    locked: v.locked,
    project: {
      id: p.id,
      title: p.title,
      description: p.description,
      mode: p.mode,
      members: p.members.map(({ id, name, rollNo, github }) => ({ id, name, detail: rollNo, github })),
      guide: p.guide,
      startsOn: dayOf(p.startsOn),
      dueOn: dayOf(p.dueOn),
      status: p.status,
      repo: p.repo,
    },
    github: v.github
      ? {
          totalWeeks: v.github.totalWeeks,
          teamWeekly: v.github.teamWeekly,
          members: v.github.members.map((m) => ({
            id: m.studentId,
            name: m.name,
            github: m.github,
            commits: m.commits,
            // A-244: the web keeps lines changed per member, not additions and deletions apart.
            additions: m.lines,
            deletions: 0,
            activeWeeks: m.activeWeeks,
          })),
          recent: v.github.recent,
        }
      : null,
    tracker: v.tracker ? { tasks: v.tracker.tasks.map(taskOf), dueSoon: v.tracker.dueSoon.map(taskOf) } : null,
    reviews: v.reviews.map((r) => ({ id: r.id, title: r.title, heldOn: dayOf(r.heldOn), marks: null, maxMarks: null })),
  });
});
