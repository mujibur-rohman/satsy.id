import { randomBytes, randomInt } from 'node:crypto';

export const TELEGRAM_CODE_PREFIX = 'lnk_';
export const WHATSAPP_CODE_PREFIX = 'SATSY-';

export const TELEGRAM_CODE_TTL_MINUTES = 30;
export const WHATSAPP_CODE_TTL_MINUTES = 15;

/** No 0/O/1/I: a person retypes this one off a screen (F01 §6). */
const UNAMBIGUOUS_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const WHATSAPP_CODE_LENGTH = 4;

/**
 * Rides in a Telegram deep link, so no human ever types it — which buys a full
 * alphabet and enough length that guessing is not a strategy.
 */
export function telegramLinkCode(): string {
  return TELEGRAM_CODE_PREFIX + randomBytes(16).toString('base64url');
}

/**
 * `SATSY-7K2M`. Short because it is copied by hand into WhatsApp, and short is
 * affordable here: guessing one means sending a million messages to the pool
 * number, which WhatsApp's own rate limits make impossible long before the
 * 15-minute window closes.
 *
 * `randomInt` rather than `randomBytes % length`, which would bias the first
 * 24 letters of a 32-letter alphabet.
 */
export function whatsappLinkCode(): string {
  let code = '';

  for (let index = 0; index < WHATSAPP_CODE_LENGTH; index += 1) {
    code += UNAMBIGUOUS_ALPHABET[randomInt(UNAMBIGUOUS_ALPHABET.length)];
  }

  return WHATSAPP_CODE_PREFIX + code;
}

export function expiryFromNow(minutes: number, now = new Date()): Date {
  return new Date(now.getTime() + minutes * 60 * 1000);
}
