import { z } from 'zod';
import { listMyNotifications } from '@/lib/data/notifications';
import { query, studentRoute } from '@/lib/mobile/route';
import { page } from '@/lib/mobile/shapes';
import { pageSize } from '@/lib/schemas/common';

// M16e (MOB-07, approved by Swagat on 26 Nov 2026): the student's notifications, latest first.
const Query = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});

export const GET = studentRoute(async (_session, request) => {
  const { page: pageNo } = await query(request, Query);
  const { rows, total } = await listMyNotifications(pageNo);
  return Response.json(page(rows, pageNo, pageSize, total));
});
