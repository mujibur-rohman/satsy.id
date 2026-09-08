import { describe, expect, it } from 'vitest';
import { isConversationClose } from './conversation-intent.js';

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
