import { z } from 'zod';
import { moveTask } from '@/app/(app)/courses/[offeringId]/projects/actions';
import { getProject } from '@/lib/data/projects';
import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { studentRouteWith, unwrap } from '@/lib/mobile/route';
import { Project } from '@/lib/models/project';
import { TASK_STATUSES } from '@/lib/schemas/projects';

// M16e (MOB-07, approved by Swagat on 26 Nov 2026): the web's moveTask (07 §13 moves); the answer is the task as moved.
export const POST = studentRouteWith(
  z.object({ status: z.enum(TASK_STATUSES) }),
  async (_session, { status }, { projectId = '', taskId = '' }) => {
    unwrap(await moveTask({ taskId, to: status }));
    await db();
    const project = await Project.findById(projectId, { offeringId: 1 }).lean();
    if (!project) throw new AppError('NOT_FOUND', 'Project not found.');
    const view = await getProject(String(project.offeringId), projectId);
    const task = view.tracker?.tasks.find((t) => t.id === taskId);
    if (!task) throw new AppError('NOT_FOUND', 'Task not found.');
    return Response.json({
      ...task,
      assignee: { id: task.assignee.id, name: task.assignee.name, detail: task.assignee.rollNo },
    });
  },
);
