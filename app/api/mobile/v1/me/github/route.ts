import { unlinkOwnGithub } from '@/lib/data/users';
import { noContent, studentRoute } from '@/lib/mobile/route';

// M16 (MOB-03, approved by Swagat on 26 Nov 2026).
export const DELETE = studentRoute(async ({ viewer }) => {
  await unlinkOwnGithub(viewer);
  return noContent();
});
