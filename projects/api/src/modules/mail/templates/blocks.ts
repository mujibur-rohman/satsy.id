import {
  MASCOTS,
  escapeHtml as e,
  fonts,
  light,
  mascotUrl,
  notice as noticeColors,
  type Mascot,
  type NoticeTone,
} from './brand.js';

// Every block is a table row fragment inside the card. Tables, not divs:
// Outlook for Windows still lays email out with Word's rendering engine.

const MASCOT_HEIGHT = 128;

export function mascotBlock(mascot: Mascot, alt: string): string {
  const { width, height } = MASCOTS[mascot];
  const scaledWidth = Math.round((width / height) * MASCOT_HEIGHT);
  return `<tr><td align="center" style="padding:0 0 24px">
<img src="${mascotUrl(mascot)}" width="${scaledWidth}" height="${MASCOT_HEIGHT}" alt="${e(alt)}" style="display:block;border:0;outline:none;width:${scaledWidth}px;height:${MASCOT_HEIGHT}px">
</td></tr>`;
}

export function headingBlock(text: string): string {
  return `<tr><td class="s-ink s-h1" style="padding:0 0 16px;font-family:${fonts.heading};font-size:32px;line-height:1.2;font-weight:700;color:${light.ink}">${e(text)}</td></tr>`;
}

export function paragraphBlock(text: string): string {
  return `<tr><td class="s-ink" style="padding:0 0 16px;font-family:${fonts.body};font-size:17px;line-height:1.6;color:${light.ink}">${e(text)}</td></tr>`;
}

export function noticeBlock(tone: NoticeTone, label: string, text: string): string {
  const colors = noticeColors[tone];
  // The label carries the meaning in words, so the tint is never the only
  // signal of what kind of notice this is.
  return `<tr><td style="padding:8px 0 24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="s-notice" style="background:${colors.background};border-radius:12px;padding:16px;font-family:${fonts.body};font-size:15px;line-height:1.6;color:${colors.text}">
<span class="s-notice-text" style="color:${colors.text}"><strong>${e(label)}</strong> ${e(text)}</span>
</td></tr></table>
</td></tr>`;
}

export function detailsBlock(rows: { label: string; value: string }[]): string {
  const cells = rows
    .map((row, index) => {
      const border = index === 0 ? '' : `border-top:1px solid ${light.line};`;
      return `<tr>
<td class="s-muted s-line" style="${border}padding:12px 0;font-family:${fonts.body};font-size:14px;line-height:1.4;color:${light.muted}">${e(row.label)}</td>
<td class="s-ink s-line" align="right" style="${border}padding:12px 0 12px 16px;font-family:${fonts.body};font-size:15px;line-height:1.4;font-weight:600;font-variant-numeric:tabular-nums;color:${light.ink}">${e(row.value)}</td>
</tr>`;
    })
    .join('');
  return `<tr><td style="padding:8px 0 24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="s-panel" style="background:${light.panel};border-radius:12px;padding:4px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${cells}</table>
</td></tr></table>
</td></tr>`;
}

export function actionBlock(label: string, url: string): string {
  const href = e(url);
  // Padding sits on the <a>, so the whole 48px-tall button is clickable and
  // not only the words in it.
  return `<tr><td style="padding:8px 0 16px">
<table role="presentation" class="s-button-table" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="s-button" align="center" style="background:${light.primary};border-radius:12px">
<a class="s-button-link" href="${href}" target="_blank" style="display:inline-block;padding:12px 24px;font-family:${fonts.body};font-size:15px;line-height:24px;font-weight:600;color:${light.onPrimary};text-decoration:none;border-radius:12px">${e(label)}</a>
</td></tr></table>
</td></tr>
<tr><td class="s-muted" style="padding:0 0 24px;font-family:${fonts.body};font-size:13px;line-height:1.5;color:${light.muted}">
Tombolnya tidak bisa diklik? Buka link ini:<br>
<a class="s-link" href="${href}" target="_blank" style="color:${light.link};word-break:break-all">${href}</a>
</td></tr>`;
}
