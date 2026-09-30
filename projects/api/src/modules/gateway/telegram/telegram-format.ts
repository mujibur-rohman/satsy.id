/** Render a conservative Markdown subset using only Telegram-supported HTML.
 * Escape all source text, including raw HTML, and never reprocess generated tags.
 * Unsupported or unfinished Markdown stays readable as literal text.
 */
export function telegramHtml(text: string): string {
  const tokens =
    /```(?:[\w+-]+\n)?([\s\S]*?)```|`([^`\n]+)`|\[([^\]\n]+)\]\((https?:\/\/(?:[^\s()]+|\([^\s()]*\))+)\)|\*\*([^*]+)\*\*|\*([^*\n]+)\*|__([^_]+)__|~~([^~]+)~~/g;
  let html = '';
  let offset = 0;
  for (const match of text.matchAll(tokens)) {
    html += escapeHtml(text.slice(offset, match.index));
    const [, block, code, label, url, bold, singleBold, underlineBold, strike] = match;
    if (block !== undefined) html += `<pre>${escapeHtml(block)}</pre>`;
    else if (code !== undefined) html += `<code>${escapeHtml(code)}</code>`;
    else if (url !== undefined) {
      html += `<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`;
    } else if (strike !== undefined) html += `<s>${escapeHtml(strike)}</s>`;
    else html += `<b>${escapeHtml(bold ?? singleBold ?? underlineBold)}</b>`;
    offset = match.index + match[0].length;
  }
  return html + escapeHtml(text.slice(offset));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
