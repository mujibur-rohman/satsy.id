/**
 * Satsy's palette as email can use it. The source of truth is
 * projects/app/CLAUDE.md; these are the same roles, inlined because most mail
 * clients strip <style> and ignore CSS variables.
 *
 * Two deliberate picks from that guide, both for contrast:
 * - The button label is ink, not white. White on #F97A3D is 2.67:1 and fails
 *   AA; ink is 5.04:1. The web app's --primary-foreground made the same call.
 * - The footer uses `muted`, not `faint`. #9C8574 on cream is 3.26:1, which is
 *   too little for 13px text.
 */
export const light = {
  page: '#FFF6EC',
  card: '#FFFFFF',
  panel: '#FFF6EC',
  line: '#EADCCB',
  ink: '#3D2B1F',
  muted: '#6B5344',
  link: '#B24A16',
  primary: '#F97A3D',
  onPrimary: '#3D2B1F',
} as const;

export const dark = {
  page: '#1B1310',
  card: '#291D18',
  panel: '#33241D',
  line: '#3F2E25',
  ink: '#F5E9DE',
  muted: '#BFA893',
  link: '#FFB183',
  primary: '#FF9557',
  onPrimary: '#3D2B1F',
} as const;

export type NoticeTone = 'success' | 'warning' | 'danger';

/** Tint + text pairs from the status table, all ≥ 6:1. */
export const notice: Record<NoticeTone, { background: string; text: string }> = {
  success: { background: '#E3F5EC', text: '#1B5F41' },
  warning: { background: '#FEF3DC', text: '#7A5407' },
  danger: { background: '#FCE9E9', text: '#8E2626' },
};

// Web fonts only load in Apple Mail and iOS. Everywhere else the fallback is
// what people see, so it is picked to stay round and warm rather than default.
export const fonts = {
  heading: `'Baloo 2', 'Trebuchet MS', Arial, sans-serif`,
  body: `'Plus Jakarta Sans', 'Segoe UI', Helvetica, Arial, sans-serif`,
  stylesheet:
    'https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700&family=Plus+Jakarta+Sans:wght@400;600&display=swap',
} as const;

/**
 * Images are served by the web app from projects/app/public. Always the
 * production host: an email opened next week cannot load from localhost.
 */
const ASSETS = 'https://satsy.id';

export const logoUrl = `${ASSETS}/icon.png`;

export const MASCOTS = {
  happy: { file: 'happy.png', width: 474, height: 512 },
  chat: { file: 'chat.png', width: 512, height: 467 },
  clock: { file: 'clock.png', width: 402, height: 512 },
  document: { file: 'document.png', width: 449, height: 512 },
  notFound: { file: 'not-found.png', width: 455, height: 512 },
} as const;

export type Mascot = keyof typeof MASCOTS;

export const mascotUrl = (mascot: Mascot) =>
  `${ASSETS}/mascot/${MASCOTS[mascot].file}`;

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
