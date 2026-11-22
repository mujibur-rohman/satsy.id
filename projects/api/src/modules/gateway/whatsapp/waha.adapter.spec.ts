import type { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { WahaApi } from './waha-api.js';
import {
  WahaAdapter,
  verifyWahaSignature,
  wahaMessageId,
} from './waha.adapter.js';
import type { WhatsAppPacer } from './whatsapp-pacer.service.js';

/** Pacing is exercised in whatsapp-pacer.spec.ts; here it must only not sleep. */
const pacer = { pace: async () => null } as unknown as WhatsAppPacer;

const incoming = {
  event: 'message',
  session: 'default',
  payload: {
    id: 'm1',
    from: '628123@c.us',
    fromMe: false,
    timestamp: 1700000000,
    body: 'SATSY-7K2M',
  },
};
function setup() {
  const api = new WahaApi(
    new ConfigService({
      channels: { wahaApiKey: 'test-key', wahaUrl: 'http://localhost:3200' },
    }),
  );
  const receipts = new Map<string, string>();
  const redis = {
    get: vi.fn(async (key: string) => receipts.get(key) ?? null),
    set: vi.fn(async (key: string, value: string) => {
      receipts.set(key, value);
      return 'OK';
    }),
  };
  const inbox = {
    getBackend: () => ({ client: Promise.resolve(redis) }),
  } as unknown as Queue;
  return { api, redis, inbox, adapter: new WahaAdapter(api, inbox, pacer) };
}
afterEach(() => vi.unstubAllGlobals());
describe('WAHA connector', () => {
  it('validates the documented SHA-512 webhook signature over exact bytes', () => {
    const body = Buffer.from(
      '{"event":"message","session":"default","engine":"WEBJS"}',
    );
    const signature =
      '208f8a55dde9e05519e898b10b89bf0d0b3b0fdf11fdbf09b6b90476301b98d8097c462b2b17a6ce93b6b47a136cf2e78a33a63f6752c2c1631777076153fa89';
    expect(
      verifyWahaSignature(body, signature, 'sha512', 'my-secret-key'),
    ).toBe(true);
    expect(
      verifyWahaSignature(
        Buffer.concat([body, Buffer.from(' ')]),
        signature,
        'sha512',
        'my-secret-key',
      ),
    ).toBe(false);
    expect(verifyWahaSignature(body, 'bad', 'sha512', 'my-secret-key')).toBe(
      false,
    );
    expect(
      verifyWahaSignature(body, signature, 'sha256', 'my-secret-key'),
    ).toBe(false);
    expect(verifyWahaSignature(body, signature, 'sha512', undefined)).toBe(
      false,
    );
  });
  it('normalizes text and keeps channel-neutral identity', () => {
    const { adapter } = setup();
    expect(adapter.normalise(incoming)).toMatchObject({
      channel: 'whatsapp',
      channelUserId: '628123@c.us',
      channelMessageId: 'm1',
      text: 'SATSY-7K2M',
      receivedAt: new Date(1700000000000),
    });
    expect(
      adapter.normalise({
        ...incoming,
        payload: { ...incoming.payload, from: '628123@s.whatsapp.net' },
      })?.channelUserId,
    ).toBe('628123@c.us');
  });
  it.each([
    { ...incoming, session: 'another-session' },
    { ...incoming, event: 'session.status' },
    ...['status@broadcast', '123@newsletter'].map((from) => ({
      ...incoming,
      payload: { ...incoming.payload, from },
    })),
    { ...incoming, payload: { ...incoming.payload, fromMe: true } },
  ])(
    'ignores groups, broadcasts, own messages and foreign sessions',
    (event) => {
      expect(setup().adapter.normalise(event)).toBeNull();
    },
  );
  it('accepts only explicit WhatsApp group calls and keeps sender separate from the group', () => {
    const { adapter } = setup();
    const group = {
      ...incoming,
      me: { id: '628999@c.us' },
      payload: {
        ...incoming.payload,
        from: '123@g.us',
        participant: '628123@c.us',
        body: 'halo semua',
      },
    };
    expect(adapter.normalise(group)).toBeNull();
    expect(
      adapter.normalise({
        ...group,
        payload: { ...group.payload, body: '/satsy ingetin rapat' },
      }),
    ).toMatchObject({
      chatType: 'group',
      channelUserId: '123@g.us',
      senderId: '628123@c.us',
      addressedToBot: true,
    });
    expect(
      adapter.normalise({
        ...group,
        payload: { ...group.payload, body: 'halo @628999' },
      })?.addressedToBot,
    ).toBe(true);
    expect(
      adapter.normalise({
        ...group,
        payload: {
          ...group.payload,
          body: 'halo',
          replyTo: { id: 'true_123@g.us_SENT' },
        },
      })?.addressedToBot,
    ).toBe(true);
    expect(
      adapter.normalise({
        ...group,
        payload: { ...group.payload, body: '/sambunggrup ABCDEF123456' },
      })?.addressedToBot,
    ).toBe(false);
  });
  it('normalizes WAHA join and leave events without storing group content', () => {
    const { adapter } = setup();
    const payload = {
      group: { id: '123@g.us', subject: 'Trip' },
      timestamp: 1700000000,
    };
    expect(
      adapter.normalise({
        event: 'group.v2.join',
        session: 'default',
        payload,
      }),
    ).toMatchObject({
      channelUserId: '123@g.us',
      botMembership: 'joined',
      raw: null,
    });
    expect(
      adapter.normalise({
        event: 'group.v2.leave',
        session: 'default',
        payload,
      }),
    ).toMatchObject({
      channelUserId: '123@g.us',
      botMembership: 'left',
      raw: null,
    });
  });
  it('normalizes voice notes and reply context', () => {
    const result = setup().adapter.normalise({
      ...incoming,
      payload: {
        ...incoming.payload,
        hasMedia: true,
        media: {
          url: 'http://localhost:3000/api/files/a.ogg',
          mimetype: 'audio/ogg',
          filename: 'voice.ogg',
        },
        replyTo: { id: 'previous' },
      },
    });
    expect(result?.media?.[0]).toMatchObject({
      kind: 'audio',
      mimeType: 'audio/ogg',
      fileName: 'voice.ogg',
    });
    expect(result?.replyToMessageId).toBe('previous');
  });
  it('sends with credentials and deduplicates concurrent deliveries', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ id: 'sent-1' }), { status: 200 }),
      );
    vi.stubGlobal('fetch', fetcher);
    const { adapter } = setup();
    const message = { text: 'hello', idempotencyKey: 'reminder-1' };
    const [first, duplicate] = await Promise.all([
      adapter.send('628123@c.us', message),
      adapter.send('628123@c.us', message),
    ]);
    expect(first.channelMessageId).toBe('sent-1');
    expect(duplicate.deduplicated).toBe(true);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(String(fetcher.mock.calls[0][0])).toBe(
      'http://localhost:3200/api/sendText',
    );
    expect(fetcher.mock.calls[0][1].headers['X-Api-Key']).toBe('test-key');
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({
      session: 'default',
      chatId: '628123@c.us',
      text: 'hello',
    });
  });
  it('downloads only from the configured WAHA origin, never the supplied host', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('bytes'));
    vi.stubGlobal('fetch', fetcher);
    const { api } = setup();
    expect(
      (
        await api.download('https://attacker.example/api/files/a.pdf')
      ).toString(),
    ).toBe('bytes');
    expect(String(fetcher.mock.calls[0][0])).toBe(
      'http://localhost:3200/api/files/a.pdf',
    );
    expect(fetcher.mock.calls[0][1].redirect).toBe('error');
    await expect(
      api.download('http://localhost:3000/api/sessions'),
    ).rejects.toThrow('Invalid WAHA media path');
  });
  it('reports non-working sessions as disconnected and propagates send failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{"status":"SCAN_QR_CODE"}')),
    );
    expect((await setup().adapter.health()).connected).toBe(false);
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response('secret upstream data', { status: 503 }),
        ),
    );
    await expect(
      setup().adapter.send('628123@c.us', { text: 'hi', idempotencyKey: 'x' }),
    ).rejects.toThrow('WAHA HTTP 503');
  });
});

describe('WAHA delivery response regression', () => {
  it.each([
    [{ id: 'normalized-id' }, 'normalized-id'],
    [{ id: { _serialized: 'true_123@c.us_WEBJS' } }, 'true_123@c.us_WEBJS'],
    [
      { key: { id: 'NOWEB', remoteJid: '123@s.whatsapp.net', fromMe: true } },
      'true_123@c.us_NOWEB',
    ],
    [
      { key: { id: 'LID', remoteJid: '123@lid', fromMe: true } },
      'true_123@lid_LID',
    ],
  ])('reads supported provider IDs %j', (response, id) => {
    expect(wahaMessageId(response)).toBe(id);
  });
  it('does not resend NOWEB deliveries after the adapter restarts', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({
            key: { id: 'NOWEB', remoteJid: '123@lid', fromMe: true },
          }),
        ),
      );
    vi.stubGlobal('fetch', fetcher);
    const { api, inbox, adapter } = setup();
    const message = { text: 'Okay.', idempotencyKey: 'turn-1' };
    expect((await adapter.send('123@lid', message)).channelMessageId).toBe(
      'true_123@lid_NOWEB',
    );
    expect(
      (await new WahaAdapter(api, inbox, pacer).send('123@lid', message))
        .deduplicated,
    ).toBe(true);
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('does not resend an accepted response with an unfamiliar schema', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response('{"accepted":true}'));
    vi.stubGlobal('fetch', fetcher);
    const { adapter, api, inbox } = setup();
    const message = { text: 'hello', idempotencyKey: 'turn-unknown' };
    await adapter.send('123@c.us', message);
    await new WahaAdapter(api, inbox, pacer).send('123@c.us', message);
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('retries receipt persistence without sending again', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response('{"key":{"id":"SENT"}}'));
    vi.stubGlobal('fetch', fetcher);
    const { adapter, redis } = setup();
    redis.set.mockRejectedValueOnce(new Error('Redis temporarily offline'));
    const message = { text: 'hello', idempotencyKey: 'turn-redis' };
    await expect(adapter.send('123@c.us', message)).rejects.toThrow(
      'Redis temporarily offline',
    );
    await adapter.send('123@c.us', message);
    expect(fetcher).toHaveBeenCalledOnce();
  });
});

describe('WhatsApp file and formatting regression', () => {
  it('sends original document bytes and MIME type instead of a download link', async () => {
    const { api, adapter } = setup();
    const request = vi
      .spyOn(api, 'request')
      .mockResolvedValue({ id: 'file-sent' });
    await adapter.send('628123@c.us', {
      text: '',
      idempotencyKey: 'document-1',
      media: {
        kind: 'document',
        data: Buffer.from('test-document'),
        fileName: 'KTP.jpg',
        mimeType: 'image/jpeg',
        caption: '**Dokumen** kamu',
      },
    });
    expect(request).toHaveBeenCalledExactlyOnceWith('/api/sendFile', {
      session: 'default',
      chatId: '628123@c.us',
      file: {
        filename: 'KTP.jpg',
        mimetype: 'image/jpeg',
        data: Buffer.from('test-document').toString('base64'),
      },
      caption: '*Dokumen* kamu',
    });
  });
  it('sends the bot number as a contact card', async () => {
    const { api, adapter } = setup();
    vi.spyOn(api, 'getMe').mockResolvedValue({ id: '6281111@c.us' });
    const request = vi
      .spyOn(api, 'request')
      .mockResolvedValue({ id: 'card-sent' });
    await adapter.send('628123@c.us', {
      text: '',
      idempotencyKey: 'card-1',
      ownContactCard: { name: 'satsy' },
    });
    expect(request).toHaveBeenCalledExactlyOnceWith('/api/sendContactVcard', {
      session: 'default',
      chatId: '628123@c.us',
      contacts: [
        {
          fullName: 'satsy',
          organization: '',
          phoneNumber: '+6281111',
          whatsappId: '6281111',
        },
      ],
    });
  });
  it('skips the contact card when the bot number is unknown', async () => {
    const { api, adapter } = setup();
    vi.spyOn(api, 'getMe').mockRejectedValue(new Error('offline'));
    const request = vi.spyOn(api, 'request');
    await adapter.send('628123@c.us', {
      text: '',
      idempotencyKey: 'card-2',
      ownContactCard: { name: 'satsy' },
    });
    expect(request).not.toHaveBeenCalled();
  });
  it('converts Markdown bold before sending text', async () => {
    const { api, adapter } = setup();
    const request = vi
      .spyOn(api, 'request')
      .mockResolvedValue({ id: 'text-sent' });
    await adapter.send('628123@c.us', {
      text: '**Catatan** tersimpan.',
      idempotencyKey: 'format-1',
    });
    expect(request).toHaveBeenCalledWith(
      '/api/sendText',
      expect.objectContaining({ text: '*Catatan* tersimpan.' }),
    );
  });
});
