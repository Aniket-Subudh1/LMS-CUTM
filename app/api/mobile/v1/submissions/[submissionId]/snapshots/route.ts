import { z } from 'zod';
import { addSnapshot } from '@/app/(attempt)/courses/[offeringId]/assessments/[aid]/attempt/actions';
import { noContent, studentRouteWith, unwrap } from '@/lib/mobile/route';

// M16d (MOB-06, approved by Swagat on 26 Nov 2026): the web's addSnapshot, after the app's upload (POST /uploads).
export const POST = studentRouteWith(z.object({ key: z.string().trim().min(1).max(500) }), async (_s, { key }, p) => {
  unwrap(await addSnapshot({ submissionId: p.submissionId ?? '', key }));
  return noContent();
});
