import { getMyResults } from '@/lib/data/exams';
import { studentRoute } from '@/lib/mobile/route';

// M16e (MOB-07, approved by Swagat on 26 Nov 2026): the published grade sheets, latest first.
export const GET = studentRoute(async () => {
  const sheets = (await getMyResults()).filter((s) => s.publishedAt !== null);
  sheets.sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0));
  return Response.json(sheets);
});
