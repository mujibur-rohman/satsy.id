import { createHmac } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { ConfigService } from '@nestjs/config';
import { WahaApi } from './waha-api.js';
import { WahaAdapter } from './waha.adapter.js';
import type { WhatsAppPacer } from './whatsapp-pacer.service.js';

describe('WAHA HTTP ingress', () => {
  let adapter: WahaAdapter;
  let url: string;
  const add = vi.fn();
  beforeEach(async () => {
    add.mockReset().mockResolvedValue({ id: 'job' });
    adapter = new WahaAdapter(
      new WahaApi(
        new ConfigService({
          channels: {
            wahaApiKey: 'test-key',
            wahaHookHmacKey: 'test-hmac',
            gatewayPort: 0,
            gatewayHost: '127.0.0.1',
          },
        }),
      ),
      { add } as never,
      { pace: async () => null } as unknown as WhatsAppPacer,
    );
    await adapter.start(vi.fn());
    const server = (adapter as unknown as { server: Server }).server;
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/webhooks/waha`;
  });
  afterEach(async () => {
    await adapter?.stop();
  });
  function send(body: string, signed = true) {
    return fetch(url, {
      method: 'POST',
      body,
      headers: {
        'X-Webhook-Hmac': signed
          ? createHmac('sha512', 'test-hmac').update(body).digest('hex')
          : 'bad',
        'X-Webhook-Hmac-Algorithm': 'sha512',
      },
    });
  }
  const event = {
    event: 'message',
    session: 'default',
    payload: { id: 'm1', from: '628123@c.us', fromMe: false, body: 'hello' },
  };
  it('rejects unauthenticated traffic before enqueueing', async () => {
    expect((await send(JSON.stringify(event), false)).status).toBe(401);
    expect(add).not.toHaveBeenCalled();
  });
  it('acknowledges only persisted messages and uses one job id across event variants', async () => {
    expect((await send(JSON.stringify(event))).status).toBe(202);
    expect(
      (await send(JSON.stringify({ ...event, event: 'message.any' }))).status,
    ).toBe(202);
    expect(add.mock.calls[0][2].jobId).toBe(add.mock.calls[1][2].jobId);
    expect(add.mock.calls[0][1]).toMatchObject({
      channel: 'whatsapp',
      channelMessageId: 'm1',
      raw: null,
    });
  });
  it('returns a retryable failure when durable enqueue fails', async () => {
    add.mockRejectedValue(new Error('redis unavailable'));
    expect((await send(JSON.stringify(event))).status).toBe(503);
  });
  it('ignores own and unaddressed group messages without enqueueing', async () => {
    expect(
      (
        await send(
          JSON.stringify({
            ...event,
            payload: { ...event.payload, fromMe: true },
          }),
        )
      ).status,
    ).toBe(202);
    expect(
      (
        await send(
          JSON.stringify({
            ...event,
            payload: { ...event.payload, from: '123@g.us' },
          }),
        )
      ).status,
    ).toBe(202);
    expect(add).not.toHaveBeenCalled();
  });
  it('queues an addressed group message with no provider payload', async () => {
    const group = {
      ...event,
      payload: {
        ...event.payload,
        from: '123@g.us',
        participant: '628123@c.us',
        body: '/satsy daftar tugas',
      },
    };
    expect((await send(JSON.stringify(group))).status).toBe(202);
    expect(add.mock.calls[0][1]).toMatchObject({
      chatType: 'group',
      channelUserId: '123@g.us',
      senderId: '628123@c.us',
      raw: null,
    });
  });
  it('rejects malformed JSON and unrelated routes', async () => {
    expect((await send('{broken')).status).toBe(400);
    expect(
      (await fetch(url.replace('/webhooks/waha', '/channels'))).status,
    ).toBe(404);
  });
});
