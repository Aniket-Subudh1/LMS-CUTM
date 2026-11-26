import { createToken } from '@/lib/auth/tokens';
import { AppError } from '@/lib/errors';
import { githubConfigured, oauthAuthorizeUrl } from '@/lib/integrations/github';
import { studentRoute } from '@/lib/mobile/route';

// M16 (MOB-03, approved by Swagat on 26 Nov 2026): the app opens this URL in a browser; GitHub returns to
// /api/auth/github/callback, which ends at <APP_URL>/profile?github=…, where the app closes the browser.
export const POST = studentRoute(async ({ viewer, token }) => {
  if (!githubConfigured()) throw new AppError('CONFLICT', 'GitHub is not set up yet. Ask an administrator.');
  const state = await createToken({ uid: viewer.id, sv: token.sv, purpose: 'github-app' });
  return Response.json({ url: oauthAuthorizeUrl(state) });
});
