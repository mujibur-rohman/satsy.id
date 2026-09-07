import { afterEach, describe, expect, it, vi } from 'vitest';
import { TelegramApi } from './telegram-api.js';
import { TelegramAdapter } from './telegram.adapter.js';

afterEach(() => vi.unstubAllGlobals());

describe('Telegram document delivery', () => {
  it('uploads the exact original bytes and filename as multipart data', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({
        json: async () => ({ ok: true, result: { message_id: 42 } }),
      });
    vi.stubGlobal('fetch', fetchMock);
    const adapter = new TelegramAdapter(new TelegramApi('test-token'));
    const data = Buffer.from([0, 1, 255, 80, 68, 70]);
    const message = {
      text: '',
      media: { kind: 'document' as const, data, fileName: 'Logo Asli.png' },
      idempotencyKey: 'file-1',
    };
    await adapter.send('123', message);
    await adapter.send('123', message);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url.endsWith('/sendDocument')).toBe(true);
    expect(options.headers).toBeUndefined();
    const form = options.body as FormData;
    expect(form.get('chat_id')).toBe('123');
    const file = form.get('document') as File;
    expect(file.name).toBe('Logo Asli.png');
    expect(Buffer.from(await file.arrayBuffer())).toEqual(data);
  });

  it('retries a failed upload and does not treat it as delivered', async () => {
    const sendDocument = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ message_id: 42 });
    const adapter = new TelegramAdapter({
      sendDocument,
    } as unknown as TelegramApi);
    const message = {
      text: '',
      media: {
        kind: 'document' as const,
        data: Buffer.from('PDF'),
        fileName: 'report.pdf',
      },
      idempotencyKey: 'retry-file',
    };
    await expect(adapter.send('123', message)).rejects.toThrow('offline');
    await adapter.send('123', message);
    expect(sendDocument).toHaveBeenCalledTimes(2);
  });

  it('retries accompanying text without duplicating an already delivered file', async () => {
    const sendDocument = vi.fn().mockResolvedValue({ message_id: 42 });
    const sendMessage = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ message_id: 43 });
    const adapter = new TelegramAdapter({
      sendDocument,
      sendMessage,
    } as unknown as TelegramApi);
    const message = {
      text: 'Ini filenya.',
      media: {
        kind: 'document' as const,
        data: Buffer.from('PDF'),
        fileName: 'report.pdf',
      },
      idempotencyKey: 'retry-text',
    };
    await expect(adapter.send('123', message)).rejects.toThrow('offline');
    await adapter.send('123', message);
    expect(sendDocument).toHaveBeenCalledTimes(1);
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });
});
