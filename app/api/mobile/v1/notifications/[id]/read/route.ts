import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { noContent, studentRoute } from '@/lib/mobile/route';
import { Notification } from '@/lib/models/notification';
import { objectId } from '@/lib/schemas/common';

// M16e (MOB-07, approved by Swagat on 26 Nov 2026): as the web's openNotification, without its redirect: the student's
// own row only.
export const POST = studentRoute(async ({ viewer }, _request, { id = '' }) => {
  if (!objectId.safeParse(id).success) throw new AppError('NOT_FOUND', 'Not found.');
  await db();
  const row = await Notification.findOneAndUpdate(
    { _id: id, userId: viewer.id },
    { $min: { readAt: new Date() } },
    { projection: { _id: 1 } },
  ).lean();
  if (!row) throw new AppError('NOT_FOUND', 'Not found.');
  return noContent();
});
