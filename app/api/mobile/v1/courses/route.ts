import { z } from 'zod';
import { listMyOfferings } from '@/lib/data/workspace';
import { db } from '@/lib/db';
import { query, studentRoute } from '@/lib/mobile/route';
import { page } from '@/lib/mobile/shapes';
import { Offering } from '@/lib/models/offering';
import { pageSize } from '@/lib/schemas/common';

// M16b (MOB-04, approved by Swagat on 26 Nov 2026): My courses. The web's page size applies (10), and the answer says
// so in `pageSize`.
const Query = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  q: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'completed']).optional(),
});

export const GET = studentRoute(async (_session, request) => {
  const { page: pageNo, q, status } = await query(request, Query);
  const { rows, total } = await listMyOfferings(pageNo, { q, status });
  await db();
  const categories = await Offering.find({ _id: { $in: rows.map((r) => r.id) } }, { category: 1 }).lean();
  const categoryOf = new Map(categories.map((o) => [String(o._id), o.category]));
  const items = rows.map((row) => ({
    id: row.id,
    title: row.title,
    code: row.code,
    courseTitle: row.courseTitle,
    section: row.section,
    termCode: row.termCode,
    status: row.status,
    category: categoryOf.get(row.id) ?? 'ugc',
    credits: row.credits,
    coverKey: row.coverKey,
    faculty: row.faculty,
    progress:
      row.view.as === 'learner'
        ? { completed: row.view.completed, published: row.view.published }
        : { completed: 0, published: 0 },
  }));
  return Response.json(page(items, pageNo, pageSize, total));
});
