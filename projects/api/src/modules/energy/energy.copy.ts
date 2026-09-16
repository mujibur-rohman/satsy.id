import { isEnglishLocale } from '../../common/types/locale.type.js';
import type { PlanTier } from '../users/plan.js';

/**
 * Every energy message a person can read in chat.
 *
 * The numbers and the refill date are filled in, never written into the
 * sentence: F11 §2 changes the numbers more often than it changes the
 * wording. Max has nothing to upgrade to, so it is never told to.
 */
export interface EnergyCopy {
  empty: (tier: PlanTier, refillsOn: string) => string;
  low: (remaining: number, refillsOn: string) => string;
  last: (tier: PlanTier, refillsOn: string) => string;
}

export const ENERGY_COPY: EnergyCopy = {
  empty: (tier, refillsOn) =>
    tier === 'max'
      ? `Energy kamu sudah habis. Pesanmu tetap aku simpan, dan energy terisi lagi ${refillsOn}. Pengingat tetap jalan seperti biasa.`
      : `Energy kamu sudah habis. Pesanmu tetap aku simpan. Energy terisi lagi ${refillsOn}, atau upgrade paket biar bisa lanjut sekarang. Pengingat tetap jalan seperti biasa.`,
  low: (remaining, refillsOn) =>
    `⚡ Energy kamu tinggal ${remaining} sampai ${refillsOn}.`,
  last: (tier, refillsOn) =>
    tier === 'max'
      ? `⚡ Itu energy terakhirmu di periode ini. Terisi lagi ${refillsOn}.`
      : `⚡ Itu energy terakhirmu di periode ini. Terisi lagi ${refillsOn}, atau upgrade paket buat nambah.`,
};

export const ENERGY_COPY_EN: EnergyCopy = {
  empty: (tier, refillsOn) =>
    tier === 'max'
      ? `You're out of energy. I saved your message, and your energy refills on ${refillsOn}. Reminders keep running as usual.`
      : `You're out of energy. I saved your message. Your energy refills on ${refillsOn}, or upgrade your plan to keep going now. Reminders keep running as usual.`,
  low: (remaining, refillsOn) =>
    `⚡ You have ${remaining} energy left until ${refillsOn}.`,
  last: (tier, refillsOn) =>
    tier === 'max'
      ? `⚡ That was your last energy this cycle. It refills on ${refillsOn}.`
      : `⚡ That was your last energy this cycle. It refills on ${refillsOn}, or upgrade your plan for more.`,
};

export function energyCopy(locale: string | undefined): EnergyCopy {
  return isEnglishLocale(locale) ? ENERGY_COPY_EN : ENERGY_COPY;
}

/** `2026-10-01` as the person reading it would write it: "1 Oktober". */
export function refillDate(
  refillsOn: string,
  locale: string | undefined,
): string {
  const [year, month, day] = refillsOn.split('-').map(Number);

  return new Intl.DateTimeFormat(isEnglishLocale(locale) ? 'en-US' : 'id-ID', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
  }).format(new Date(Date.UTC(year!, month! - 1, day!)));
}
