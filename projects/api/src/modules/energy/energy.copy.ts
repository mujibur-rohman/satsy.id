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
  /**
   * Every later "out of energy" reply on the same day, after `empty` (or the
   * ingest refusal) was sent once in full (SAT-Q15). One line, never silence.
   */
  stillEmpty: (tier: PlanTier, refillsOn: string) => string;
}

export const ENERGY_COPY: EnergyCopy = {
  empty: (tier, refillsOn) =>
    tier === 'free'
      ? 'Paket Gratis mendapat 0 energy bulanan. Pesanmu tetap aku simpan. Beli energy tambahan di Pengaturan Energy atau upgrade paket untuk memakai asisten AI. Dashboard dan pengingat tetap tersedia.'
      : tier === 'max'
        ? `Energy kamu sudah habis. Pesanmu tetap aku simpan. Beli energy tambahan di Pengaturan Energy atau tunggu isi ulang ${refillsOn}. Pengingat tetap jalan seperti biasa.`
        : `Energy kamu sudah habis. Pesanmu tetap aku simpan. Beli energy tambahan di Pengaturan Energy, upgrade paket, atau tunggu isi ulang ${refillsOn}. Pengingat tetap jalan seperti biasa.`,
  low: (remaining, refillsOn) =>
    `⚡ Energy kamu tinggal ${remaining} sampai ${refillsOn}.`,
  last: (tier, refillsOn) =>
    tier === 'free'
      ? '⚡ Itu energy tambahan terakhirmu. Paket Gratis tidak mendapat isi ulang energy bulanan. Beli tambahan atau upgrade paket untuk melanjutkan chat AI; pengingat tetap jalan.'
      : tier === 'max'
        ? `⚡ Itu energy terakhirmu di periode ini. Beli tambahan di Pengaturan Energy atau tunggu ${refillsOn}.`
        : `⚡ Itu energy terakhirmu di periode ini. Beli tambahan, upgrade paket, atau tunggu ${refillsOn}.`,
  stillEmpty: (tier, refillsOn) =>
    tier === 'free'
      ? 'Tersimpan. Energy masih habis.'
      : `Tersimpan. Energy masih habis, terisi lagi ${refillsOn}.`,
};

export const ENERGY_COPY_EN: EnergyCopy = {
  empty: (tier, refillsOn) =>
    tier === 'free'
      ? 'Free includes 0 monthly energy. I saved your message. Buy more in Energy settings or upgrade your plan to use the AI assistant. Dashboard access and reminders stay available.'
      : tier === 'max'
        ? `You're out of energy. I saved your message. Buy more in Energy settings or wait for the ${refillsOn} refill. Reminders keep running as usual.`
        : `You're out of energy. I saved your message. Buy more in Energy settings, upgrade your plan, or wait for the ${refillsOn} refill. Reminders keep running as usual.`,
  low: (remaining, refillsOn) =>
    `⚡ You have ${remaining} energy left until ${refillsOn}.`,
  last: (tier, refillsOn) =>
    tier === 'free'
      ? '⚡ That was your last purchased energy. Free has no monthly energy refill. Top up or upgrade your plan to keep using AI chat; reminders keep running.'
      : tier === 'max'
        ? `⚡ That was your last energy this cycle. Buy more in Energy settings or wait until ${refillsOn}.`
        : `⚡ That was your last energy this cycle. Buy more, upgrade your plan, or wait until ${refillsOn}.`,
  stillEmpty: (tier, refillsOn) =>
    tier === 'free'
      ? 'Saved. Still out of energy.'
      : `Saved. Still out of energy until ${refillsOn}.`,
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
