import { GroupsService } from './groups.service.js';
import type { InboundMessage } from '../gateway/channel-adapter.js';

const groupMessage: InboundMessage = {
  channel: 'telegram',
  chatType: 'supergroup',
  channelUserId: '-100123',
  senderId: '99',
  channelMessageId: '42',
  receivedAt: new Date(),
  text: '@satsy ingetin rapat besok jam 10',
  addressedToBot: true,
  raw: { unrelated: 'provider payload' },
};

function setup() {
  const query = vi.fn().mockResolvedValue([
    {
      id: 'group-1',
      status: 'active',
      workspace_user_id: 'workspace-1',
    },
  ]);
  const add = vi.fn().mockResolvedValue(undefined);
  const accept = vi.fn().mockResolvedValue({
    userId: 'workspace-1',
    inboundMessageId: 'message-1',
  });
  const enqueue = vi.fn().mockResolvedValue(undefined);
  const ingest = vi.fn().mockResolvedValue(undefined);
  const service = new GroupsService(
    { query } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { add } as never,
    {
      getOrThrow: (key: string) =>
        key === 'channels'
          ? { telegramGroupPrivacyConfirmed: true }
          : { complexModel: 'test', maxOutputTokens: 1000 },
    } as never,
    {} as never,
    {} as never,
    { accept } as never,
    { enqueue } as never,
    { enqueue: ingest } as never,
  );
  return { service, query, add, accept, enqueue, ingest };
}

it('keeps group activation disabled until Telegram privacy is confirmed', async () => {
  const service = new GroupsService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {
      getOrThrow: (key: string) =>
        key === 'channels'
          ? { telegramGroupPrivacyConfirmed: false }
          : { complexModel: 'test', maxOutputTokens: 1000 },
    } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  await expect(service.requestActivation({} as never)).rejects.toThrow(
    'Mode privasi bot Telegram',
  );
});

describe('Telegram group privacy gate', () => {
  it('does not store, queue, or answer an unaddressed group message', async () => {
    const { service, query, add } = setup();
    await service.handle({ ...groupMessage, addressedToBot: false });
    expect(query).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });

  it('drops private linking codes before the group queue', async () => {
    const { service, query, add } = setup();
    await service.handle({ ...groupMessage, text: '/start SATSY-7K2M' });
    await service.handle({ ...groupMessage, text: 'SATSY-7K2M' });
    expect(query).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });

  it('queues addressed messages under the group workspace without the provider payload', async () => {
    const { service, accept, enqueue } = setup();
    await service.handle(groupMessage);
    expect(accept).toHaveBeenCalledOnce();
    expect(accept.mock.calls[0][0]).toBe('workspace-1');
    expect(accept.mock.calls[0][1]).toMatchObject({
      chatType: 'supergroup',
      channelUserId: '-100123',
      raw: null,
    });
    expect(enqueue).toHaveBeenCalledOnce();
  });

  it('queues group media for ingestion under the same workspace', async () => {
    const { service, ingest } = setup();
    await service.handle({
      ...groupMessage,
      text: '@satsy simpan dokumen ini',
      media: [
        {
          id: 'file-1',
          kind: 'document',
          data: 'AQ==',
          fileName: 'agenda.pdf',
          mimeType: 'application/pdf',
        },
      ] as never,
    });
    expect(ingest).toHaveBeenCalledWith('workspace-1', 'message-1');
  });
});

it('formats group reminders, lists, and completion replies', async () => {
  // reminders reject past due dates, so pin the clock before the fixture date
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-09-30T00:00:00.000Z'));
  const { service } = setup();
  const query = vi.fn().mockResolvedValue([{ id: 'item-1' }]);
  const manager = { query } as never;
  const item = {
    id: 'item-1',
    kind: 'reminder',
    title: 'Rapat tim',
    body: null,
    due_at: new Date('2026-10-01T03:00:00.000Z'),
    status: 'active',
  } as never;
  const base = {
    kind: 'reminder',
    title: 'Rapat tim',
    body: null,
    due_at: '2026-10-01T03:00:00.000Z',
    target_id: null,
    reply: null,
  } as const;
  const create = await service['applyAction'](
    manager,
    'group-1',
    groupMessage,
    { ...base, action: 'create' },
    [],
    'Asia/Jakarta',
  );
  expect(create).toBe(
    '*⏰ Pengingat grup tersimpan*\n\nRapat tim\n🗓️ Waktu: 1 Okt 2026, 10.00',
  );

  const list = await service['applyAction'](
    manager,
    'group-1',
    groupMessage,
    { ...base, action: 'list' },
    [item],
    'Asia/Jakarta',
  );
  expect(list).toBe(
    '*📋 Agenda grup*\n\n1. Rapat tim\n🗓️ Waktu: 1 Okt 2026, 10.00',
  );

  const done = await service['applyAction'](
    manager,
    'group-1',
    groupMessage,
    { ...base, action: 'done', target_id: 'item-1' },
    [item],
    'Asia/Jakarta',
  );
  expect(done).toBe('*✅ Item grup selesai*\n\nRapat tim');
  vi.useRealTimers();
});
