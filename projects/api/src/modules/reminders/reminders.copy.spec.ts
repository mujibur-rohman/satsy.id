import { REMINDER_COPY } from './reminders.copy.js';

const PERSONAS = ['ringkas', 'ramah', 'tegas'] as const;

describe('persona-aware reminder copy', () => {
  it('changes tone while preserving the reminder fact', () => {
    const title = 'bayar listrik';
    const replies = PERSONAS.map((persona) =>
      REMINDER_COPY.due(title, persona),
    );

    expect(new Set(replies).size).toBe(3);
    expect(replies.every((reply) => reply.includes(title))).toBe(true);
  });

  it('keeps every heads-up explicit about its countdown', () => {
    for (const persona of PERSONAS) {
      expect(REMINDER_COPY.soon('meeting', 15, persona)).toContain('15 menit');
    }
  });

  /**
   * F09-usulan §4.5: the ⏰ is an icon on a message scanned while walking, not
   * a tone — which is why it survives the prompt's no-emoji rule everywhere
   * except Asisten, who does not use emoji at all.
   */
  it('leaves Asisten without the clock emoji the other two carry', () => {
    expect(REMINDER_COPY.due('bayar listrik', 'ringkas')).not.toContain('⏰');
    expect(REMINDER_COPY.soon('gym', 15, 'ringkas')).not.toContain('⏰');

    for (const persona of ['ramah', 'tegas'] as const) {
      expect(REMINDER_COPY.due('bayar listrik', persona)).toContain('⏰');
      expect(REMINDER_COPY.soon('gym', 15, persona)).toContain('⏰');
    }
  });

  /** Reporting the hour back is what makes Asisten a role and not a length. */
  it('lets Asisten alone report the due hour', () => {
    expect(REMINDER_COPY.due('bayar listrik', 'ringkas', '09.00')).toBe(
      '09.00 — bayar listrik.',
    );
    expect(REMINDER_COPY.due('bayar listrik', 'ringkas')).toBe(
      'bayar listrik.',
    );
    expect(REMINDER_COPY.due('bayar listrik', 'tegas', '09.00')).not.toContain(
      '09.00',
    );
  });

  it('opens the digest without blaming anyone for an outage', () => {
    const titles = ['bayar listrik', 'telepon klien', 'kirim invoice'];

    for (const persona of PERSONAS) {
      const digest = REMINDER_COPY.missedDigest(titles, persona);

      expect(digest).toContain('3');
      expect(digest).not.toMatch(/lagi\.|kamu selalu/i);
      expect(titles.every((title) => digest.includes(title))).toBe(true);
    }
  });
});
