import { z } from 'zod';
import { GET as download } from '@/app/api/files/[...key]/route';
import { AppError } from '@/lib/errors';
import { query, studentRoute } from '@/lib/mobile/route';
import { fileNameOf } from '@/lib/mobile/shapes';

// M16b (MOB-04, approved by Swagat on 26 Nov 2026): the web's own download check (06 §5, re-checked every time), but
// the presigned URL comes back as JSON for the app's player and viewer instead of a redirect. It lives 600 s.
const Query = z.object({ key: z.string().trim().min(1).max(500) });
const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export const GET = studentRoute(async (_session, request) => {
  const { key } = await query(request, Query);
  const answer = await download(request, { params: Promise.resolve({ key: key.split('/') }) });
  const url = answer.status === 302 ? answer.headers.get('location') : null;
  if (!url) throw new AppError('NOT_FOUND', 'File not found.');
  const disposition = new URL(url).searchParams.get('response-content-disposition') ?? '';
  const named = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)?.[1];
  return Response.json({
    url,
    expiresAt: new Date(Date.now() + 600_000),
    contentType: TYPES[key.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream',
    fileName: named ? decodeURIComponent(named) : fileNameOf(key),
  });
});
