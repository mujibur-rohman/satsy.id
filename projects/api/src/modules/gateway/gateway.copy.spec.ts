import { describe, expect, it } from 'vitest';
import { GATEWAY_COPY, gatewayCopy } from './gateway.copy.js';

const PERSONAS = ['ringkas', 'ramah', 'tegas'] as const;

describe('GATEWAY_COPY persona actions', () => {
  it('uses distinct confirmations for every persona', () => {
    expect(GATEWAY_COPY.actionDone('ringkas')).toBe('Selesai.');
    expect(GATEWAY_COPY.actionDone('ramah')).toBe('Udah selesai, aku coret ya.');
    expect(GATEWAY_COPY.actionDone('tegas')).toBe('Beres, gue coret.');
  });

  it('keeps the snooze time visible in every persona', () => {
    for (const persona of PERSONAS) {
      expect(GATEWAY_COPY.actionSnoozed('10.00', persona)).toContain('10.00');
    }
  });

  /**
   * Snooze copy stays useful and never turns either friend into a scold.
   */
  it('never scolds on a snooze', () => {
    for (const persona of PERSONAS) {
      expect(GATEWAY_COPY.actionSnoozed('10.00', persona)).not.toContain(
        'Jangan lewatkan lagi',
      );
    }

    expect(GATEWAY_COPY.actionSnoozed('10.00', 'tegas')).toBe(
      'Oke, gue colek lagi 10.00.',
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

    // Ajudan reports in: "saya", never "aku", and no emoji.
    const ajudan = GATEWAY_COPY.welcome('ringkas');
    expect(ajudan).toContain('Saya satsy');
    expect(ajudan).not.toContain('😊');
    expect(ajudan).not.toMatch(/\baku\b/);

    expect(GATEWAY_COPY.welcome()).toBe(GATEWAY_COPY.welcome('ramah'));
  });

  it('localizes welcome, fallback, and button actions for English users', () => {
    const copy = gatewayCopy('en-US');

    expect(copy.welcome('ringkas')).toContain('Connected. I’m satsy');
    expect(copy.agentUnavailable).toContain('temporarily unavailable');
    expect(copy.textOnly).toContain('only read text');
    expect(copy.actionDone('ramah')).toBe('All done. I crossed it off.');
    expect(copy.actionSnoozed('10:00 AM', 'ringkas')).toContain('10:00 AM');
    expect(copy.actionGone('tegas')).toContain('already gone');
  });

  it('falls back to Indonesian for unknown and missing locales', () => {
    expect(gatewayCopy(undefined)).toBe(GATEWAY_COPY);
    expect(gatewayCopy('fr-FR')).toBe(GATEWAY_COPY);
  });
});
