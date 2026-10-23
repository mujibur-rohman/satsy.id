import { afterEach, describe, expect, it, vi } from 'vitest';
import { envSchema } from '../../../config/env.validation.js';
import { TelegramApi } from './telegram-api.js';

afterEach(() => vi.unstubAllGlobals());

describe('Telegram API address', () => {
  it('keeps the official default in configuration and requests', async () => {
    const env = envSchema.parse({
      DATABASE_URL: 'postgresql://localhost/satsy_e2e',
      REDIS_URL: 'redis://localhost/9',
      SESSION_SECRET: 'x'.repeat(32),
    });
    expect(env.TELEGRAM_API_URL).toBe('https://api.telegram.org');
    const request = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, result: true })));
    vi.stubGlobal('fetch', request);
    await new TelegramApi('test-token').getMe();
    expect(request.mock.calls[0][0]).toBe('https://api.telegram.org/bottest-token/getMe');
  });

  it('uses an override, including its path prefix, for methods and downloads', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, result: true })))
      .mockResolvedValueOnce(new Response('fixture'));
    vi.stubGlobal('fetch', request);
    const api = new TelegramApi('test-token', 'http://localhost:3999/telegram/');
    await api.getMe();
    expect(await api.downloadFile('invoice.pdf')).toEqual(Buffer.from('fixture'));
    expect(request.mock.calls.map(([url]) => url)).toEqual([
      'http://localhost:3999/telegram/bottest-token/getMe',
      'http://localhost:3999/telegram/file/bottest-token/invoice.pdf',
    ]);
  });

  it('rejects an invalid override', () => {
    expect(envSchema.shape.TELEGRAM_API_URL.safeParse('not-a-url').success).toBe(false);
  });
});
