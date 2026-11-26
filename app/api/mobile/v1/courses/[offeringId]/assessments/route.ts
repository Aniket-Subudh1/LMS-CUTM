import { z } from 'zod';
import { listOfferingAssessments } from '@/lib/data/assessments';
import { query, studentRoute } from '@/lib/mobile/route';
import { assessmentRowOf, page } from '@/lib/mobile/shapes';
import { pageSize } from '@/lib/schemas/common';
import { ASSESSMENT_STATES } from '@/lib/schemas/assessment';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): the course's Assessments (or Records) tab.
const Query = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  records: z.stringbool().optional(),
  state: z.enum(ASSESSMENT_STATES).optional(),
});

export const GET = studentRoute(async (_session, request, { offeringId = '' }) => {
  const { page: pageNo, records, state } = await query(request, Query);
  const list = await listOfferingAssessments(offeringId, { records, state }, pageNo);
  const items = list.view === 'student' ? list.rows.map((row) => assessmentRowOf(offeringId, row)) : [];
  return Response.json(page(items, pageNo, pageSize, list.view === 'student' ? list.total : 0));
});
