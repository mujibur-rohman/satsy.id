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
  const query = vi.fn();
  const add = vi.fn().mockResolvedValue(undefined);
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
  );
  return { service, query, add };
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

  it('queues only addressed messages without the provider payload', async () => {
    const { service, add } = setup();
    await service.handle(groupMessage);
    expect(add).toHaveBeenCalledOnce();
    expect(add.mock.calls[0][0]).toBe('group.turn');
    expect(add.mock.calls[0][1]).toMatchObject({
      chatType: 'supergroup',
      channelUserId: '-100123',
      senderId: '99',
      raw: null,
    });
  });
});
