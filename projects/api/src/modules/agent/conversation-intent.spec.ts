import { describe, expect, it } from 'vitest';
import {
  ambiguousReminderClock,
  eventStartQuestion,
  isConversationClose,
  needsEventStart,
  needsReminderTime,
  reminderDayPeriodQuestion,
  reminderTimeQuestion,
  requiresCaptureTool,
  requiresReminderTool,
} from './conversation-intent.js';

describe('isConversationClose', () => {
  it.each([
    'nanti ya',
    'saya mau mastiin aja',
    'oke, noted',
    'sip makasih',
    'saya cek dulu',
    'udah jelas, terima kasih',
  ])('recognises a conversational close: %s', (text) => {
    expect(isConversationClose(text)).toBe(true);
  });

  it.each([
    'ingetin aku nanti',
    'oke, ingetin besok jam 9',
    'catat kode BETA-20260907-R03',
    'jam berapa tadi?',
    'tolong kirim file itu',
    'https://satsy.id',
  ])('keeps work or ambiguous input in the model path: %s', (text) => {
    expect(isConversationClose(text)).toBe(false);
  });

  it('does not mistake an empty or very long message for a close', () => {
    expect(isConversationClose('   ')).toBe(false);
    expect(isConversationClose('oke '.repeat(40))).toBe(false);
  });
});

describe('ambiguous reminder clock guard', () => {
  it('catches an ambiguous hour in a reminder or a time answer', () => {
    expect(ambiguousReminderClock('ingatkan besok jam 8 rapat')).toBe('8');
    expect(ambiguousReminderClock('jam 8', true)).toBe('8');
    expect(ambiguousReminderClock('pukul 8.30 aja', true)).toBe('8.30');
  });

  it('allows explicit periods and 24-hour clocks', () => {
    expect(ambiguousReminderClock('ingatkan besok jam 8 pagi')).toBeUndefined();
    expect(ambiguousReminderClock('jam 20', true)).toBeUndefined();
    expect(ambiguousReminderClock('jam 8', false)).toBeUndefined();
  });

  it('renders the clarification in the account language', () => {
    expect(reminderDayPeriodQuestion('8', 'id-ID')).toBe(
      'Jam 8 pagi atau malam?',
    );
    expect(reminderDayPeriodQuestion('8', 'en-US')).toBe(
      'Do you mean 8 AM or PM?',
    );
  });
});

describe('required reminder tool', () => {
  it('requires a tool for a complete capture and a completed clarification', () => {
    expect(requiresReminderTool('ingatkan besok jam 9 pagi rapat')).toBe(true);
    expect(requiresReminderTool('pagi', true)).toBe(true);
  });

  it('does not force a tool while time is still missing', () => {
    expect(requiresReminderTool('ingatkan besok rapat')).toBe(false);
    expect(requiresReminderTool('nggak jadi', true)).toBe(false);
  });
});

describe('required capture tool', () => {
  it.each([
    'catat nomor meter 12345',
    'simpan sebagai catatan: ide campaign',
    'buat tugas revisi proposal',
    'tambahkan kontak Budi 08123456789',
    'buat acara besok jam 14.00 meeting',
  ])('requires a real tool result before claiming success: %s', (text) => {
    expect(requiresCaptureTool(text)).toBe(true);
  });

  it('lets an event without a time ask before using a tool', () => {
    expect(requiresCaptureTool('buat acara besok meeting')).toBe(false);
    expect(needsEventStart('buat acara besok meeting')).toBe(true);
    expect(eventStartQuestion('id-ID')).toBe('Acaranya mulai kapan?');
  });

  it('clarifies a 12-hour event clock before creating it', () => {
    expect(ambiguousReminderClock('buat acara besok jam 8 meeting')).toBe('8');
  });
});

describe('reminder time guard', () => {
  it.each([
    'buatin pengingat besok pawai',
    'buat pengingat hari Senin meeting',
    'ingetin bayar listrik tanggal 20',
    'remind me tomorrow to call Budi',
  ])('requires a clock before creating: %s', (text) => {
    expect(needsReminderTime(text)).toBe(true);
  });

  it.each([
    'ingetin besok jam 9 pawai',
    'buat pengingat 3 menit lagi minum obat',
    'remind me in 2 hours to leave',
    'ingatkan nanti malam mau nongkrong',
    'ingetin sesuatu',
    'hapus pengingat besok',
    'pengingat saya besok apa?',
  ])('does not block a complete or non-create request: %s', (text) => {
    expect(needsReminderTime(text)).toBe(false);
  });

  it('keeps the deterministic question localized and persona-aware', () => {
    expect(reminderTimeQuestion('id-ID', 'ramah')).toBe(
      'Jam berapa kamu mau aku ingatkan?',
    );
    expect(reminderTimeQuestion('en-US', 'ringkas')).toBe(
      'What time should I set the reminder for?',
    );
  });
});
