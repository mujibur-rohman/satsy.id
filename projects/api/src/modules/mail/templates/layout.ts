import {
  actionBlock,
  detailsBlock,
  headingBlock,
  mascotBlock,
  noticeBlock,
  paragraphBlock,
} from './blocks.js';
import {
  dark,
  escapeHtml as e,
  fonts,
  light,
  logoUrl,
  type Mascot,
  type NoticeTone,
} from './brand.js';
import type { MailMessage } from '../mail-job.js';

/**
 * One email, described by its content rather than its markup. Every field is
 * plain text and is escaped on the way in — a user's name is never HTML.
 *
 * The order on the page is fixed: mascot, heading, paragraphs, notice,
 * details, button, closing. Emails that all read the same way are emails
 * people learn to scan.
 */
export interface EmailSpec {
  subject: string;
  /** The grey line next to the subject in the inbox list. */
  preheader: string;
  /** At most one, and only where it earns its place — see CLAUDE.md, Maskot. */
  mascot?: { name: Mascot; alt: string };
  heading: string;
  paragraphs: string[];
  notice?: { tone: NoticeTone; label: string; text: string };
  details?: { label: string; value: string }[];
  action?: { label: string; url: string };
  closing?: string[];
  /** Why this person got this email. Required: it is what separates us from spam. */
  reason: string;
}

export type RenderedEmail = Pick<MailMessage, 'subject' | 'html' | 'text'>;

const SIGN_OFF = ['Sampai ngobrol lagi di chat,', 'Satsy'];

export function renderEmail(spec: EmailSpec): RenderedEmail {
  if (spec.action && !/^https?:\/\//.test(spec.action.url)) {
    throw new Error(`Email action URL must be http(s): ${spec.action.url}`);
  }
  return {
    subject: spec.subject,
    html: renderHtml(spec),
    text: renderText(spec),
  };
}

function renderHtml(spec: EmailSpec): string {
  const body = [
    spec.mascot ? mascotBlock(spec.mascot.name, spec.mascot.alt) : '',
    headingBlock(spec.heading),
    ...spec.paragraphs.map(paragraphBlock),
    spec.notice ? noticeBlock(spec.notice.tone, spec.notice.label, spec.notice.text) : '',
    spec.details?.length ? detailsBlock(spec.details) : '',
    spec.action ? actionBlock(spec.action.label, spec.action.url) : '',
    ...(spec.closing ?? []).map(paragraphBlock),
    `<tr><td class="s-ink" style="padding:8px 0 0;font-family:${fonts.body};font-size:17px;line-height:1.6;color:${light.ink}">${SIGN_OFF.map(e).join('<br>')}</td></tr>`,
  ].join('\n');

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${e(spec.subject)}</title>
<link rel="stylesheet" href="${fonts.stylesheet}">
<style>
body{margin:0;padding:0;-webkit-text-size-adjust:100%}
img{-ms-interpolation-mode:bicubic}
@media (max-width:600px){
.s-gutter{padding:24px 16px 32px!important}
.s-card{padding:32px 24px!important}
.s-h1{font-size:26px!important}
.s-button-table{width:100%!important}
.s-button-link{display:block!important;text-align:center!important}
}
@media (prefers-color-scheme:dark){
.s-page{background:${dark.page}!important}
.s-card{background:${dark.card}!important;border-color:${dark.line}!important}
.s-panel,.s-notice{background:${dark.panel}!important}
.s-line{border-color:${dark.line}!important}
.s-ink,.s-notice-text{color:${dark.ink}!important}
.s-muted{color:${dark.muted}!important}
.s-link{color:${dark.link}!important}
.s-button{background:${dark.primary}!important}
}
</style>
</head>
<body class="s-page" style="margin:0;padding:0;background:${light.page}">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all">${e(spec.preheader)}${'&#8199;&#65279;&#847;'.repeat(40)}</div>
<table role="presentation" class="s-page" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${light.page}">
<tr><td class="s-gutter" align="center" style="padding:32px 16px 48px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
<tr><td style="padding:0 8px 24px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding:0 8px 0 0"><img src="${logoUrl}" width="40" height="40" alt="" style="display:block;border:0;width:40px;height:40px;border-radius:999px"></td>
<td class="s-ink" style="font-family:${fonts.heading};font-size:24px;line-height:1;font-weight:700;color:${light.ink}">Satsy</td>
</tr></table>
</td></tr>
<tr><td class="s-card" style="background:${light.card};border:1px solid ${light.line};border-radius:20px;padding:32px;box-shadow:0 2px 8px rgba(61,43,31,0.06)">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${body}
</table>
</td></tr>
<tr><td class="s-muted" style="padding:24px 8px 0;font-family:${fonts.body};font-size:13px;line-height:1.5;color:${light.muted}">
${e(spec.reason)}<br>
Satsy, asisten pribadimu di WhatsApp dan Telegram. <a class="s-link" href="https://satsy.id" target="_blank" style="color:${light.link}">satsy.id</a>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function renderText(spec: EmailSpec): string {
  const sections: string[] = [spec.heading, ...spec.paragraphs];
  if (spec.notice) sections.push(`${spec.notice.label} ${spec.notice.text}`);
  if (spec.details?.length) {
    sections.push(spec.details.map((row) => `${row.label}: ${row.value}`).join('\n'));
  }
  if (spec.action) sections.push(`${spec.action.label}:\n${spec.action.url}`);
  sections.push(...(spec.closing ?? []), SIGN_OFF.join('\n'));
  sections.push(`--\n${spec.reason}\nSatsy, asisten pribadimu di WhatsApp dan Telegram. https://satsy.id`);
  return sections.join('\n\n');
}
