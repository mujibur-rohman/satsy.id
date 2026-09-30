import { describe, expect, it } from 'vitest';
import { telegramHtml } from './telegram-format.js';

describe('Telegram message formatting', () => {
  it('renders the reported file reply with a short clickable label and bold filename', () => {
    expect(
      telegramHtml(
        'Ada **cv-syahrul.pdf**. [Download Logo](https://storage.example/logo.jpg?X-Amz-Signature=abc&X-Amz-Expires=300).',
      ),
    ).toBe(
      'Ada <b>cv-syahrul.pdf</b>. <a href="https://storage.example/logo.jpg?X-Amz-Signature=abc&amp;X-Amz-Expires=300">Download Logo</a>.',
    );
  });

  it('renders the compact response heading from Satsy', () => {
    expect(telegramHtml('*Pengingat terpasang*\nBayar listrik')).toBe(
      '<b>Pengingat terpasang</b>\nBayar listrik',
    );
  });

  it('escapes HTML and quotes in both text and link attributes', () => {
    expect(
      telegramHtml('<b>raw</b> & [A & B](https://example.com/"quote")'),
    ).toBe(
      '&lt;b&gt;raw&lt;/b&gt; &amp; <a href="https://example.com/&quot;quote&quot;">A &amp; B</a>',
    );
  });

  it('keeps code literal without interpreting links or bold inside it', () => {
    expect(telegramHtml('`**literal**`\n```html\n<a> & **text**\n```')).toBe(
      '<code>**literal**</code>\n<pre>&lt;a&gt; &amp; **text**\n</pre>',
    );
  });

  it('leaves incomplete markup, filenames and unsafe link schemes as text', () => {
    const text = '**belum selesai file_name.pdf [buka](javascript:alert(1))';
    expect(telegramHtml(text)).toBe(text);
  });

  it('preserves parentheses in link destinations and formats multiple tokens', () => {
    expect(
      telegramHtml(
        '[Report](https://example.com/report(1).pdf) **satu** ~~dua~~',
      ),
    ).toBe(
      '<a href="https://example.com/report(1).pdf">Report</a> <b>satu</b> <s>dua</s>',
    );
  });
});
