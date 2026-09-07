import type { Persona } from '../../database/entities/index.js';

/**
 * Everything a reminder says, in one file. Short by design: F03 §4.1 — the
 * user is mid-something.
 *
 * The ⏰ here contradicts the "no emoji" rule in the agent prompt, and that is
 * deliberate (F03 §4.1, F09-usulan §4.5): a reminder is a notification scanned
 * while walking, so the clock works as an icon, not as a tone. Asisten still
 * gets none — that is simply who it is.
 */
export const REMINDER_COPY = {
  /**
   * `at` is the due time already formatted as `09.00`; only Asisten prints it,
   * because reporting the hour back is exactly what that role does.
   */
  due: (title: string, persona: Persona = 'ramah', at?: string): string =>
    persona === 'ringkas'
      ? at
        ? `${at} — ${title}.`
        : `${title}.`
      : persona === 'tegas'
        ? `⏰ ${title}. Sekarang.`
        : `⏰ ${title} nih, sekarang waktunya.`,

  /** The heads-up. Says how long is left, because that is the whole point. */
  soon: (title: string, minutes: number, persona: Persona = 'ramah'): string =>
    persona === 'ringkas'
      ? `${countdown(minutes)} lagi: ${title}.`
      : persona === 'tegas'
        ? `⏰ ${countdown(minutes)} lagi: ${title}. Gerak.`
        : `⏰ ${countdown(minutes)} lagi ${title} — siap-siap ya.`,

  /** One button only. "Tunda 1 jam" on a message that is early reads as nonsense. */
  leadButtons: (itemId: string) => [
    { label: 'Selesai', value: `done:${itemId}` },
  ],

  buttons: (itemId: string) => [
    { label: 'Selesai', value: `done:${itemId}` },
    { label: 'Tunda 1 jam', value: `snooze1h:${itemId}` },
    { label: 'Tunda besok', value: `snooze1d:${itemId}` },
  ],

  /**
   * F03 §5: four reminders missed during an outage arrive as one message.
   * Four notifications in a row feel like a fault, not a recovery.
   */
  missedDigest: (titles: string[], persona: Persona = 'ramah'): string =>
    [
      digestOpening(titles.length, persona),
      '',
      ...titles.map((title) => `• ${title}`),
    ].join('\n'),
} as const;

function digestOpening(count: number, persona: Persona): string {
  // Asisten counts, Mandor points at the top of the pile, Sobat says it is
  // survivable. None of them says "jangan sampai kelewat lagi": a digest
  // arrives after an outage, which was never the user's doing.
  if (persona === 'ringkas') return `${count} pengingat kelewat:`;
  if (persona === 'tegas')
    return `${count} kelewat. Mulai dari yang paling atas:`;
  return count === 1
    ? 'Ada satu yang kelewat. Santai, kita beresin:'
    : `Ada ${count} yang kelewat. Santai, kita beresin satu-satu:`;
}

/** Minutes as somebody would say them out loud. */
function countdown(minutes: number): string {
  if (minutes % (24 * 60) === 0) return `${minutes / (24 * 60)} hari`;
  if (minutes % 60 === 0) return `${minutes / 60} jam`;

  return `${minutes} menit`;
}
