import { z } from 'zod';
import { linkRepository } from '@/app/(app)/courses/[offeringId]/projects/actions';
import { noContent, studentRouteWith, unwrap } from '@/lib/mobile/route';

// M16e (MOB-07, approved by Swagat on 26 Nov 2026): the web's linkRepository (owner/repo, reachable by the GitHub App).
export const POST = studentRouteWith(
  z.object({ fullName: z.string().trim().min(3).max(200) }),
  async (_session, { fullName }, { projectId = '' }) => {
    unwrap(await linkRepository({ projectId, repo: fullName }));
    return noContent();
  },
);
