import 'server-only';
import { z } from 'zod';
import { env } from '@/lib/env';

// MOB-08: Expo's push service (docs.expo.dev/push-notifications/sending-notifications), which delivers to Android over
// FCM with the Firebase key held in the app's EAS project, so the LMS holds no Firebase credential.
const SEND_URL = 'https://exp.host/--/api/v2/push/send';
export const PUSH_BATCH = 100;

export type PushMessage = { to: string; title: string; data: { href: string; kind: string } };

const Answer = z.object({
  data: z.array(
    z.object({ status: z.enum(['ok', 'error']), details: z.object({ error: z.string().optional() }).optional() }),
  ),
});

// Sends up to 100 messages and answers the tokens Expo says no longer reach a device. A refused request (429, 5xx,
// bad credentials) throws, so the job is retried; one message's own error does not stop the others.
export async function sendPush(messages: PushMessage[]): Promise<{ gone: string[] }> {
  if (messages.length > PUSH_BATCH) throw new Error(`sendPush takes at most ${PUSH_BATCH} messages`);
  const token = env().EXPO_ACCESS_TOKEN;
  const response = await fetch(SEND_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(messages.map((m) => ({ ...m, channelId: 'updates', priority: 'high', sound: 'default' }))),
  });
  const body: unknown = await response.json().catch(() => null);
  const answer = Answer.safeParse(body);
  if (!response.ok || !answer.success) throw new Error(`Expo push failed: ${response.status} ${JSON.stringify(body)}`);
  const tickets = answer.data.data;
  return {
    gone: messages.flatMap((m, i) => {
      const ticket = tickets[i];
      return ticket?.status === 'error' && ticket.details?.error === 'DeviceNotRegistered' ? [m.to] : [];
    }),
  };
}
