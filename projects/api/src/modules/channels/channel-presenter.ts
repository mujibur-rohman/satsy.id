import type { ChannelLink } from '../../database/entities/index.js';
import type { ChannelLinkDto } from './dto/channel-link.dto.js';

/**
 * A Telegram chat id or a WhatsApp JID identifies a person outside satsy, so
 * only enough of it goes to the browser to tell two accounts apart.
 */
export function maskIdentity(channelUserId: string): string {
  const digits = channelUserId.replace(/[^\d]/g, '');
  const tail = (digits || channelUserId).slice(-4);

  return `••••${tail}`;
}

export function toChannelLinkDto(link: ChannelLink): ChannelLinkDto {
  return {
    id: link.id,
    channel: link.channel,
    maskedIdentity: maskIdentity(link.channelUserId),
    linkedAt: link.verifiedAt?.toISOString() ?? null,
  };
}
