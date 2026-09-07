import { REMINDER_COPY } from './reminders.copy.js';

describe('persona-aware reminder copy', () => {
  it('changes tone while preserving the reminder fact', () => {
    const title = 'bayar listrik';
    const replies = [
      REMINDER_COPY.due(title, 'ringkas'),
      REMINDER_COPY.due(title, 'ramah'),
      REMINDER_COPY.due(title, 'tegas'),
    ];

    expect(new Set(replies).size).toBe(3);
    expect(replies.every((reply) => reply.includes(title))).toBe(true);
  });

  it('keeps every heads-up explicit about its countdown', () => {
    for (const persona of ['ringkas', 'ramah', 'tegas'] as const) {
      expect(REMINDER_COPY.soon('meeting', 15, persona)).toContain('15 menit');
    }
  });
});
