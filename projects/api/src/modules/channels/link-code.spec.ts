import {
  WHATSAPP_CODE_PREFIX,
  telegramLinkCode,
  whatsappLinkCode,
} from './link-code.js';

describe('link codes', () => {
  it('keeps ambiguous characters out of the WhatsApp code', () => {
    const body = Array.from({ length: 500 }, () =>
      whatsappLinkCode().slice(WHATSAPP_CODE_PREFIX.length),
    ).join('');

    expect(body).not.toMatch(/[01OI]/);
    expect(body).toMatch(/^[2-9A-HJ-NP-Z]+$/);
  });

  it('keeps the Telegram code inside what a deep link accepts', () => {
    // Telegram allows A-Z a-z 0-9 _ - in the /start payload, up to 64 chars.
    for (let index = 0; index < 100; index += 1) {
      expect(telegramLinkCode()).toMatch(/^lnk_[\w-]{1,60}$/);
    }
  });

  it('does not repeat itself', () => {
    const codes = new Set(Array.from({ length: 1000 }, telegramLinkCode));

    expect(codes.size).toBe(1000);
  });
});
