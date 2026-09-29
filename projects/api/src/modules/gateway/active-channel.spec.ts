import { GatewayService } from './gateway.service.js';
import type { InboundMessage } from './channel-adapter.js';
import { OnboardingService } from '../onboarding/onboarding.service.js';
import { ChooseChannelsDto } from '../onboarding/dto/onboarding.dto.js';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

const inbound: InboundMessage = {
  channel: 'whatsapp',
  channelUserId: '628123@c.us',
  channelMessageId: 'm1',
  text: 'hello',
  receivedAt: new Date(),
  raw: null,
};
function setup(selected = 'telegram') {
  const linking = {
    identify: vi.fn().mockResolvedValue({ userId: 'user', isActive: true }),
    redeem: vi.fn().mockResolvedValue({ userId: 'user' }),
  };
  const users = {
    findById: vi
      .fn()
      .mockResolvedValue({ id: 'user', primaryChannel: selected }),
    touchLastSeen: vi.fn().mockResolvedValue(undefined),
    setRemindersPausedAt: vi.fn().mockResolvedValue(undefined),
  };
  const conversations = { accept: vi.fn().mockResolvedValue({ id: 'turn-1' }) };
  const queue = { enqueue: vi.fn() };
  const send = vi.fn();
  const gateway = new GatewayService(
    linking as never,
    users as never,
    { find: async () => null } as never,
    conversations as never,
    queue as never,
    { enqueue: vi.fn() } as never,
    { get: () => ({ send }) } as never,
  );
  return { gateway, linking, conversations, queue, send };
}
describe('single active chat channel', () => {
  it('ignores a message from a linked but unselected channel', async () => {
    const { gateway, conversations, send } = setup();
    await gateway.handle(inbound);
    expect(conversations.accept).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
  it('accepts a WhatsApp message when WhatsApp is selected', async () => {
    const { gateway, conversations, queue } = setup('whatsapp');
    await gateway.handle(inbound);
    expect(conversations.accept).toHaveBeenCalledWith('user', inbound);
    expect(queue.enqueue).toHaveBeenCalledOnce();
  });
  it('recognizes a bare WhatsApp linking code', async () => {
    const { gateway, linking } = setup('whatsapp');
    await gateway.handle({ ...inbound, text: ' satsy-7k2m ' });
    expect(linking.redeem).toHaveBeenCalledWith({
      code: 'SATSY-7K2M',
      channel: 'whatsapp',
      channelUserId: '628123@c.us',
    });
  });
  it('never redeems a private Telegram linking code from a group', async () => {
    const { gateway, linking, conversations, send } = setup('telegram');
    await gateway.handle({
      ...inbound,
      channel: 'telegram',
      chatType: 'group',
      channelUserId: '-100123',
      senderId: '99',
      text: '/start satsy-7k2m',
    });
    expect(linking.redeem).not.toHaveBeenCalled();
    expect(linking.identify).not.toHaveBeenCalled();
    expect(conversations.accept).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
  it('never redeems a private WhatsApp linking code from a group', async () => {
    const { gateway, linking, conversations } = setup('whatsapp');
    await gateway.handle({
      ...inbound,
      chatType: 'group',
      channelUserId: '123@g.us',
      senderId: '628123@c.us',
      text: 'SATSY-7K2M',
    });
    expect(linking.redeem).not.toHaveBeenCalled();
    expect(linking.identify).not.toHaveBeenCalled();
    expect(conversations.accept).not.toHaveBeenCalled();
  });
  it('does not reply on a previously unlinked identity', async () => {
    const { gateway, linking, send } = setup();
    linking.identify.mockResolvedValue({ userId: 'user', isActive: false });
    await gateway.handle(inbound);
    expect(send).not.toHaveBeenCalled();
  });
  it.each([{ channels: [] }, { channels: ['telegram', 'whatsapp'] }])(
    'rejects %j in both DTO and service',
    async ({ channels }) => {
      const dto = plainToInstance(ChooseChannelsDto, { channels });
      expect(await validate(dto)).not.toHaveLength(0);
      const service = new OnboardingService(
        {} as never,
        {} as never,
        {} as never,
        {} as never,
      );
      await expect(
        service.chooseChannels({ id: 'user' } as never, dto),
      ).rejects.toThrow('tepat satu');
    },
  );
});
