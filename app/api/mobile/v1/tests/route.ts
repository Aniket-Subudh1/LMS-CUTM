import { z } from 'zod';
import { listTests } from '@/lib/data/assessments';
import { query, studentRoute } from '@/lib/mobile/route';
import { assessmentRowOf, page } from '@/lib/mobile/shapes';
import { pageSize } from '@/lib/schemas/common';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): the standalone tests a share link let this student into.
const Query = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});

export const GET = studentRoute(async (_session, request) => {
  const { page: pageNo } = await query(request, Query);
  const list = await listTests('take', {}, pageNo);
  const items = list.view === 'take' ? list.rows.map((row) => assessmentRowOf(null, row)) : [];
  return Response.json(page(items, pageNo, pageSize, list.total));
});
