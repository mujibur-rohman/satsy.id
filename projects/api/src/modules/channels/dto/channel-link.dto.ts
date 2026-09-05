import type { Channel } from '../../../common/types/channel.type.js';

export class ChannelLinkDto {
  id: string;
  channel: Channel;
  /** Masked: the dashboard shows which account is linked, not its full id. */
  maskedIdentity: string;
  linkedAt: string | null;
}

export class TelegramLinkOfferDto {
  /** Also the `/start` payload; the deep link already carries it. */
  code: string;
  deepLink: string;
  expiresAt: string;
}

export class WhatsAppLinkOfferDto {
  /** `SATSY-XXXX`, typed by the user into WhatsApp. */
  code: string;
  /** The number to send it to. satsy never messages first (F01 §4.8). */
  phoneNumber: string;
  expiresAt: string;
}
