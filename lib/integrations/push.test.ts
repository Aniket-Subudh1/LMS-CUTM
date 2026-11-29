import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/env', () => ({ env: () => ({ EXPO_ACCESS_TOKEN: undefined, LOG_LEVEL: 'error' }) }));

const { sendPush } = await import('./push');

const message = (to: string) => ({
  to,
  title: 'Results are out',
  data: { href: '/results', kind: 'results.published' },
});

function answer(status: number, body: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('sendPush', () => {
  it('sends to the app’s channel at high priority and answers the tokens that no longer reach a phone', async () => {
    const fetch = answer(200, {
      data: [
        { status: 'ok', id: 'r1' },
        { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
        { status: 'error', message: 'too big', details: { error: 'MessageTooBig' } },
      ],
    });
    const result = await sendPush([
      message('ExponentPushToken[a]'),
      message('ExponentPushToken[b]'),
      message('ExponentPushToken[c]'),
    ]);
    expect(result).toEqual({ gone: ['ExponentPushToken[b]'] });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe('https://exp.host/--/api/v2/push/send');
    expect(JSON.parse(String(init?.body))[0]).toEqual({
      ...message('ExponentPushToken[a]'),
      channelId: 'updates',
      priority: 'high',
      sound: 'default',
    });
  });

  it('throws when the service refuses the request, so the job is retried', async () => {
    answer(503, { errors: [{ code: 'INTERNAL_SERVER_ERROR' }] });
    await expect(sendPush([message('ExponentPushToken[a]')])).rejects.toThrow('Expo push failed: 503');
  });

  it('takes at most 100 messages', async () => {
    await expect(sendPush(Array.from({ length: 101 }, (_, i) => message(`ExponentPushToken[${i}]`)))).rejects.toThrow();
  });
});
