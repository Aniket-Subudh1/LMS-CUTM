import { z } from 'zod';
import { openLink } from '@/app/(auth)/t/[token]/actions';
import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { redirectOf, studentRouteWith } from '@/lib/mobile/route';
import { TestLink } from '@/lib/models/test-link';

// M16e (MOB-07, approved by Swagat on 26 Nov 2026): the web's openLink (audience, access code, email domains), which
// sends a browser to the test; the app gets its id.
export const POST = studentRouteWith(
  z.object({ accessCode: z.string().max(40).optional() }).default({}),
  async (_session, { accessCode }, { token = '' }) => {
    await redirectOf(() => openLink({ token, accessCode }));
    await db();
    const link = await TestLink.findOne({ token }, { assessmentId: 1 }).lean();
    if (!link) throw new AppError('NOT_FOUND', 'This link does not exist.');
    return Response.json({ assessmentId: String(link.assessmentId) });
  },
);
