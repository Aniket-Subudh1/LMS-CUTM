import { unreadCount } from '@/lib/data/notifications';
import { studentRoute } from '@/lib/mobile/route';

// M16e (MOB-07, approved by Swagat on 26 Nov 2026).
export const GET = studentRoute(async () => Response.json({ count: await unreadCount() }));
