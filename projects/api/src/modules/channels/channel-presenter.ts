import type { ChannelLink } from '../../database/entities/index.js';
import type { ChannelLinkDto } from './dto/channel-link.dto.js';

export function displayIdentity(link: ChannelLink): string | null {
  if (link.channel === 'telegram') {
    return link.channelUsername ? `@${link.channelUsername}` : null;
  }

  const phone = /^(\d+)@(c\.us|s\.whatsapp\.net)$/.exec(link.channelUserId);

  return phone ? `+${phone[1]}` : null;
}

export function toChannelLinkDto(link: ChannelLink): ChannelLinkDto {
  return {
    id: link.id,
    channel: link.channel,
    displayIdentity: displayIdentity(link),
    linkedAt: link.verifiedAt?.toISOString() ?? null,
  };
}
