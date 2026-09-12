import { describe, expect, it } from 'vitest';
import { GATEWAY_COPY, gatewayCopy } from './gateway.copy.js';

const PERSONAS = ['ringkas', 'ramah', 'tegas'] as const;

describe('GATEWAY_COPY persona actions', () => {
  it('uses distinct confirmations for every persona', () => {
    expect(GATEWAY_COPY.actionDone('ringkas')).toBe('Selesai.');
    expect(GATEWAY_COPY.actionDone('ramah')).toBe('Sip, dah selesai nih, aku coret ya.');
    expect(GATEWAY_COPY.actionDone('tegas')).toBe('Sudah selesai.');
  });

  it('keeps the snooze time visible in every persona', () => {
    for (const persona of PERSONAS) {
      expect(GATEWAY_COPY.actionSnoozed('10.00', persona)).toContain('10.00');
    }
  });

  /**
   * These are read three times a day. "Jangan lewatkan lagi" on every single
   * snooze stopped being firm and became nagging (F09-usulan §4.7); Mandor
   * gets to say it once, in the mildest form there is.
   */
  it('never scolds on a snooze', () => {
    for (const persona of PERSONAS) {
      expect(GATEWAY_COPY.actionSnoozed('10.00', persona)).not.toContain(
        'Jangan lewatkan lagi',
      );
    }

    expect(GATEWAY_COPY.actionSnoozed('10.00', 'tegas')).toBe(
      'Ditunda ke 10.00. Kalo bisa ini terakhir ya.',
    );
  });

  /**
   * The persona is known before the channel is linked (the survey runs first),
   * and the first message is the one that establishes who is talking to whom.
   */
  it('greets a newly linked account in its own persona', () => {
    const greetings = PERSONAS.map((persona) => GATEWAY_COPY.welcome(persona));

    expect(new Set(greetings).size).toBe(3);
    expect(greetings.every((greeting) => greeting.includes('satsy'))).toBe(
      true,
    );

    // Asisten reports in: "saya", never "aku", and no emoji.
    const asisten = GATEWAY_COPY.welcome('ringkas');
    expect(asisten).toContain('Saya satsy');
    expect(asisten).not.toContain('😊');
    expect(asisten).not.toMatch(/\baku\b/);

    expect(GATEWAY_COPY.welcome()).toBe(GATEWAY_COPY.welcome('ramah'));
  });

  it('localizes welcome, fallback, and button actions for English users', () => {
    const copy = gatewayCopy('en-US');

    expect(copy.welcome('ringkas')).toContain('Connected. I’m satsy');
    expect(copy.agentUnavailable).toContain('temporarily unavailable');
    expect(copy.textOnly).toContain('only read text');
    expect(copy.actionDone('ramah')).toBe('Done. Crossed off.');
    expect(copy.actionSnoozed('10:00 AM', 'ringkas')).toContain('10:00 AM');
    expect(copy.actionGone('tegas')).toContain('no longer exists');
  });

  it('falls back to Indonesian for unknown and missing locales', () => {
    expect(gatewayCopy(undefined)).toBe(GATEWAY_COPY);
    expect(gatewayCopy('fr-FR')).toBe(GATEWAY_COPY);
  });
});
