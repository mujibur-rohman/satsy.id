import type { DataSource } from 'typeorm';
import type { User } from '../../database/entities/index.js';
import type { ChannelLinkingService } from '../channels/channel-linking.service.js';
import type { ChannelRegistry } from '../gateway/channel-registry.js';
import { ChannelUnavailableError } from '../gateway/channel-adapter.js';
import type { MessagesRepository } from '../messages/messages.repository.js';
import {
  DeliveryService,
  NoChannelAvailableError,
} from './delivery.service.js';

function setup(selected = 'whatsapp', links = ['telegram', 'whatsapp']) {
  const sendTelegram = vi.fn().mockResolvedValue({ channelMessageId: 'tg-1' });
  const sendWhatsApp = vi.fn().mockResolvedValue({ channelMessageId: 'wa-1' });
  const service = new DeliveryService(
    {
      get: (channel: string) => ({
        send: channel === 'telegram' ? sendTelegram : sendWhatsApp,
      }),
    } as unknown as ChannelRegistry,
    {
      listChannels: async () =>
        links.map((channel) => ({ channel, channelUserId: channel + '-user' })),
    } as unknown as ChannelLinkingService,
    { create: vi.fn() } as unknown as MessagesRepository,
    {
      getRepository: () => ({
        findOneBy: async () => ({ primaryChannel: selected }),
      }),
    } as unknown as DataSource,
  );
  return { service, sendTelegram, sendWhatsApp };
}
const user = {
  id: 'user',
  primaryChannel: 'telegram',
  locale: 'id-ID',
} as User;
const request = { text: 'reminder', idempotencyKey: 'item-1' };
describe('one active delivery channel', () => {
  it('refreshes the selection and sends only to WhatsApp', async () => {
    const { service, sendTelegram, sendWhatsApp } = setup();
    expect(await service.deliver(user, request)).toEqual({
      channel: 'whatsapp',
      fellBack: false,
    });
    expect(sendWhatsApp).toHaveBeenCalledOnce();
    expect(sendTelegram).not.toHaveBeenCalled();
  });
  it('honors an explicitly connected channel for account notices', async () => {
    const { service, sendTelegram, sendWhatsApp } = setup('whatsapp', [
      'telegram',
    ]);
    await service.deliver(user, { ...request, channel: 'telegram' });
    expect(sendTelegram).toHaveBeenCalledOnce();
    expect(sendWhatsApp).not.toHaveBeenCalled();
  });
  it('does not fall back when the active channel is unavailable', async () => {
    const { service, sendTelegram, sendWhatsApp } = setup();
    sendWhatsApp.mockRejectedValue(
      new ChannelUnavailableError('whatsapp', 'offline'),
    );
    await expect(service.deliver(user, request)).rejects.toBeInstanceOf(
      NoChannelAvailableError,
    );
    expect(sendTelegram).not.toHaveBeenCalled();
  });
  it('does not use a linked but unselected channel', async () => {
    const { service, sendTelegram } = setup('whatsapp', ['telegram']);
    await expect(service.deliver(user, request)).rejects.toBeInstanceOf(
      NoChannelAvailableError,
    );
    expect(sendTelegram).not.toHaveBeenCalled();
  });
});
