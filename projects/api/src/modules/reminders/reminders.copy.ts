import { isEnglishLocale } from '../../common/types/locale.type.js';
import type { Persona } from '../../database/entities/index.js';

function buildReminderCopy(english: boolean) {
  const countdown = (minutes: number): string => {
    if (minutes % 1440 === 0) {
      const days = minutes / 1440;
      return english
        ? `${days} ${days === 1 ? 'day' : 'days'}`
        : `${days} hari`;
    }
    if (minutes % 60 === 0) {
      const hours = minutes / 60;
      return english
        ? `${hours} ${hours === 1 ? 'hour' : 'hours'}`
        : `${hours} jam`;
    }
    return english ? `${minutes} minutes` : `${minutes} menit`;
  };

  const digestOpening = (count: number, persona: Persona): string => {
    if (!english) {
      if (persona === 'ringkas') return `${count} pengingat kelewat:`;
      if (persona === 'tegas')
        return `${count} kelewat nih. Kita angkut satu-satu:`;
      return count === 1
        ? 'Ada satu pengingat yang kelewat. Aku bantu cek:'
        : `Ada ${count} pengingat yang kelewat. Aku bantu urutkan:`;
    }
    if (persona === 'ringkas')
      return `${count} ${count === 1 ? 'reminder was' : 'reminders were'} missed:`;
    if (persona === 'tegas') return `${count} slipped by. Let’s pick them up:`;
    return count === 1
      ? 'One reminder was missed. It’s okay, let’s handle it:'
      : `${count} reminders were missed. It’s okay, let’s handle them one by one:`;
  };

  return {
    due: (title: string, persona: Persona = 'ramah', at?: string): string => {
      if (!english)
        return persona === 'ringkas'
          ? at
            ? `${at} — ${title}.`
            : `${title}.`
          : persona === 'tegas'
            ? `⏰ ${title}—waktunya, cuy.`
            : `⏰ ${title}, sekarang waktunya.`;
      return persona === 'ringkas'
        ? at
          ? `${at} — ${title}.`
          : `${title}.`
        : persona === 'tegas'
          ? `⏰ ${title}—it’s go time.`
          : `⏰ ${title}—it’s time.`;
    },
    soon: (
      title: string,
      minutes: number,
      persona: Persona = 'ramah',
    ): string => {
      const remaining = countdown(minutes);
      if (!english)
        return persona === 'ringkas'
          ? `${remaining} lagi: ${title}.`
          : persona === 'tegas'
            ? `⏰ ${remaining} lagi ${title}—ancang-ancang, cuy.`
            : `⏰ ${remaining} lagi ${title}—siap-siap, ya.`;
      return persona === 'ringkas'
        ? `${title} in ${remaining}.`
        : persona === 'tegas'
          ? `⏰ ${title} in ${remaining}—time to get moving.`
          : `⏰ ${title} in ${remaining}—time to get ready.`;
    },
    leadButtons: (itemId: string) => [
      { label: english ? 'Done' : 'Selesai', value: `done:${itemId}` },
    ],
    buttons: (itemId: string) => [
      { label: english ? 'Done' : 'Selesai', value: `done:${itemId}` },
      {
        label: english ? 'Snooze 1 hour' : 'Tunda 1 jam',
        value: `snooze1h:${itemId}`,
      },
      {
        label: english ? 'Snooze until tomorrow' : 'Tunda besok',
        value: `snooze1d:${itemId}`,
      },
    ],
    /**
     * The one message sent before reminders go quiet (F12 §6). It has to say
     * what stopped and exactly how to restart it — a pause the user never
     * learns about reads as satsy quietly breaking.
     */
    paused: (days: number, persona: Persona = 'ramah'): string => {
      if (!english) {
        if (persona === 'ringkas')
          return `Pengingat dijeda: tidak ada aktivitas ${days} hari terakhir. Balas pesan ini untuk mengaktifkan kembali.`;
        if (persona === 'tegas')
          return `Pengingat gue jeda dulu—udah ${days} hari sepi. Balas apa aja kalau mau gas lagi.`;
        return `Aku jeda pengingat kamu dulu—udah ${days} hari nggak ada kabar.\n\nBalas apa aja kalau mau aku nyalain lagi.`;
      }
      if (persona === 'ringkas')
        return `Reminders paused: no activity for ${days} days. Reply to this message to turn them back on.`;
      if (persona === 'tegas')
        return `I paused the reminders—it's been quiet for ${days} days. Reply with anything when you want to roll again.`;
      return `I've paused your reminders for now—it's been ${days} days.\n\nReply with anything and I'll switch them back on.`;
    },
    missedDigest: (titles: string[], persona: Persona = 'ramah'): string =>
      [
        digestOpening(titles.length, persona),
        '',
        ...titles.map((title) => `• ${title}`),
      ].join('\n'),
  } as const;
}

export type ReminderCopy = ReturnType<typeof buildReminderCopy>;
export const REMINDER_COPY = buildReminderCopy(false);
export const REMINDER_COPY_EN = buildReminderCopy(true);

export function reminderCopy(locale: string | undefined): ReminderCopy {
  return isEnglishLocale(locale) ? REMINDER_COPY_EN : REMINDER_COPY;
}
