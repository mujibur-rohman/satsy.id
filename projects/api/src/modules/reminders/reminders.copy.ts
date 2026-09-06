/** Everything a reminder says, in one file. Short by design: F03 §4.1 — the user is mid-something. */
export const REMINDER_COPY = {
  due: (title: string): string => `⏰ ${title}`,

  /** The heads-up. Says how long is left, because that is the whole point. */
  soon: (title: string, minutes: number): string =>
    `⏰ ${countdown(minutes)} lagi: ${title}`,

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
  missedDigest: (titles: string[]): string =>
    [
      titles.length === 1
        ? 'Ada satu pengingat yang kelewat:'
        : `Ada ${titles.length} pengingat yang kelewat:`,
      '',
      ...titles.map((title) => `• ${title}`),
    ].join('\n'),
} as const;

/** Minutes as somebody would say them out loud. */
function countdown(minutes: number): string {
  if (minutes % (24 * 60) === 0) return `${minutes / (24 * 60)} hari`;
  if (minutes % 60 === 0) return `${minutes / 60} jam`;

  return `${minutes} menit`;
}
