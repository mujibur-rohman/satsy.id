import { describe, expect, it } from 'vitest';
import { GATEWAY_COPY } from './gateway.copy.js';

describe('GATEWAY_COPY persona actions', () => {
  it('uses distinct confirmations for every persona', () => {
    expect(GATEWAY_COPY.actionDone('ringkas')).toBe('Selesai.');
    expect(GATEWAY_COPY.actionDone('ramah')).toBe('Sip, dicoret.');
    expect(GATEWAY_COPY.actionDone('tegas')).toBe(
      'Selesai. Lanjut ke berikutnya.',
    );
  });

  it('keeps the snooze time visible in every persona', () => {
    for (const persona of ['ringkas', 'ramah', 'tegas'] as const) {
      expect(GATEWAY_COPY.actionSnoozed('satu jam lagi', persona)).toContain(
        'satu jam lagi',
      );
    }
  });
});
