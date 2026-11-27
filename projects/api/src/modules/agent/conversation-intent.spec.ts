import { describe, expect, it } from 'vitest';
import {
  acceptsAdvanceReminderOffer,
  advanceReminderLeadQuestion,
  alreadySavedReply,
  ambiguousReminderClock,
  continuesProductContext,
  eventStartQuestion,
  isConversationClose,
  isSilentAcknowledgement,
  isExplicitClockAnswer,
  isPendingCancellation,
  isRedundantSaveConfirmation,
  needsEventStart,
  needsReminderTime,
  normalizeClockShorthand,
  pendingClockCreateEntity,
  pendingCancellationReply,
  reminderDayPeriodQuestion,
  reminderTimeQuestion,
  requiresCaptureTool,
  requiresDataLookupTool,
  requiresProductTool,
  requiresReminderTool,
  strictScopeReply,
  withoutGenericPostMutationFollowUp,
} from './conversation-intent.js';

describe('isConversationClose', () => {
  it.each([
    'nanti ya',
    'saya mau mastiin aja',
    'oke, noted',
    'sip makasih',
    'saya cek dulu',
    'udah jelas, terima kasih',
    'nanti aku mau cek dulu ya',
    'bentar, aku pikir-pikir dulu',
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
    // "nanti" as a time, in colloquial spelling, is a plan, not "talk later".
    'Nanti malem saya mau main futsal',
    'nanti mlm nonton bola',
    'nanti subuh berangkat',
    // "nanti" + an activity is a plan the router should see, even without a time word.
    'Nanti saya mau main futsal',
    'nanti ketemu Budi',
  ])('keeps work or ambiguous input in the model path: %s', (text) => {
    expect(isConversationClose(text)).toBe(false);
  });

  it('does not mistake an empty or very long message for a close', () => {
    expect(isConversationClose('   ')).toBe(false);
    expect(isConversationClose('oke '.repeat(40))).toBe(false);
  });
});

describe('redundant save confirmation', () => {
  it.each(['langsung simpan aja', 'simpan saja', 'iya, langsung simpan ya', 'save it'])(
    'recognises a save-only reply: %s',
    (text) => expect(isRedundantSaveConfirmation(text)).toBe(true),
  );

  it.each(['simpan tugas cuci mobil', 'langsung simpan dan ingatkan besok'])(
    'does not consume new work: %s',
    (text) => expect(isRedundantSaveConfirmation(text)).toBe(false),
  );

  it('answers clearly that the preceding write already completed', () => {
    expect(alreadySavedReply('id-ID')).toBe('Sudah tersimpan.');
    expect(alreadySavedReply('en-US')).toBe('It’s already saved.');
  });

  it('removes the generic question that caused the duplicate interaction', () => {
    expect(withoutGenericPostMutationFollowUp(
      'Udah aku simpan tugas "beresin lemari". Mau aku tambahkan detail lain atau lanjut ke tugas/ingat yang lain?',
    )).toBe('Udah aku simpan tugas "beresin lemari".');
  });
});

describe('pending clarification cancellation', () => {
  it.each(['eh ga jadi deh', 'nggak jadi', 'batalin aja', 'cancel'])(
    'recognises a cancellation: %s',
    (text) => {
      expect(isPendingCancellation(text)).toBe(true);
    },
  );

  it('does not consume a new request that merely contains similar words', () => {
    expect(
      isPendingCancellation('pengingatnya nggak jadi besok, pindah Jumat'),
    ).toBe(false);
  });

  it('answers without implying that stored data was deleted', () => {
    expect(pendingCancellationReply('id-ID')).toBe(
      'Oke, nggak jadi, belum ada yang aku ubah.',
    );
  });
});

describe('advance reminder offer', () => {
  const offer =
    'Mau aku tambahkan pengingatnya agar bunyi sebelum waktunya?';

  it('recognises a bare acceptance of the offer', () => {
    expect(acceptsAdvanceReminderOffer("oke'", offer)).toBe(true);
    expect(acceptsAdvanceReminderOffer('1 jam sebelumnya', offer)).toBe(false);
  });

  it('asks for the missing lead instead of creating another reminder', () => {
    expect(advanceReminderLeadQuestion('id-ID')).toBe(
      'Mau aku ingetin berapa lama sebelumnya—30 menit atau 1 jam?',
    );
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

describe('clock-answer shorthand', () => {
  it('normalizes common Indonesian abbreviations', () => {
    expect(normalizeClockShorthand('jm 17')).toBe('jam 17');
    expect(normalizeClockShorthand('pk13.30')).toBe('pukul13.30');
  });

  it.each(['jm 17', 'jam 17', 'pukul 13.30', 'pk 8 malam'])(
    'recognises a standalone clock answer: %s',
    (text) => expect(isExplicitClockAnswer(text)).toBe(true),
  );

  it('recovers the explicitly named task waiting for its clock', () => {
    expect(pendingClockCreateEntity(
      'Mau aku simpan sebagai tugas "URGENT: Kirim proposal" dengan deadline Jumat siang jam berapa tepatnya?',
    )).toBe('task');
  });

  it('does not invent an entity for a generic pending question', () => {
    expect(pendingClockCreateEntity('Jam berapa tepatnya?')).toBeUndefined();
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
    'tulis norek saya BCA 9883293923 atas nama Muji',
    'write down my BCA account number 9883293923',
    'simpan sebagai catatan: ide campaign',
    'buat tugas revisi proposal',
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

describe('strict product scope', () => {
  it.each([
    'mau curhat dong',
    'saya baru aja putus cinta',
    'ada saran ga biar aku senang',
    'brainstorm ide receh dong',
  ])('allows lightweight conversation: %s', (text) => {
    expect(strictScopeReply(text, 'id-ID')).toBeUndefined();
  });

  it.each([
    'siapa presiden Indonesia?',
    'tolong jelaskan cara membuat aplikasi',
  ])('still blocks factual or substantial out-of-scope work: %s', (text) => {
    expect(strictScopeReply(text, 'id-ID')).toContain('di luar yang aku kerjakan');
  });

  it.each([
    'ingatkan besok jam 9 pagi rapat',
    'catat ide produk baru',
    'tulis norek saya BCA 9883293923 atas nama Muji',
    'apa agenda saya hari ini?',
    'tolong kirim file kontrak',
    'jelaskan politik lalu ingatkan besok jam 10 pagi rapat',
    '<isi-lampiran>isi kontrak milik pengguna</isi-lampiran>',
    'daftar tugasku apa aja?',
    'pengingatku hari ini apa?',
    'tampilkan catatanku',
    'minta fileku yang kontrak',
    'show my assignments',
  ])('allows product work: %s', (text) => {
    expect(strictScopeReply(text, 'id-ID')).toBeUndefined();
  });

  it('answers a greeting in the default close-friend voice', () => {
    expect(strictScopeReply('hai', 'id-ID')).toBe(
      'Hai, aku di sini. Mau nitip pengingat, tugas, acara, catatan, file, atau cerita sebentar?',
    );
  });

  it('allows a direct answer to the assistant pending question', () => {
    expect(strictScopeReply('pagi', 'id-ID', true)).toBeUndefined();
  });

  it('keeps a short safety response for immediate-risk language', () => {
    expect(strictScopeReply('aku ingin menyakiti diri', 'id-ID')).toContain(
      'segera hubungi',
    );
  });
});

describe('product data lookup', () => {
  it.each([
    'daftar tugasku apa aja?',
    'task hari ini apa?',
    'lihat assignment saya',
    'pengingatku hari ini apa?',
    'tampilkan catatanku',
    'cari memoriku tentang Wi-Fi',
    'minta fileku yang kontrak',
    'kirim dokumennya',
  ])('requires a read tool for owned product data: %s', (text) => {
    expect(requiresDataLookupTool(text)).toBe(true);
    expect(requiresProductTool(text)).toBe(true);
  });

  it('does not turn general questions into product lookups', () => {
    expect(requiresDataLookupTool('ada saran biar senang?')).toBe(false);
  });
});

describe('contextual product follow-up', () => {
  const agendaReply =
    'Agenda aktif kamu:\n• Antar anak — besok jam 7 pagi\n• Meeting — jam 12 siang';

  it.each([
    'bukannya masih ada 1 lagi?',
    'yang tadi belum masuk',
    'terus sisanya?',
    'bukan itu',
    'yang kedua',
  ])('continues a feature discussion: %s', (text) => {
    expect(continuesProductContext(text, agendaReply)).toBe(true);
    expect(strictScopeReply(text, 'id-ID', false, true)).toBeUndefined();
    expect(requiresProductTool(text, false, true)).toBe(true);
  });

  it.each(['yaudah buatin', 'hapus aja', 'iya boleh', 'oke gas'])(
    'accepts an offer satsy just made: %s',
    (text) => {
      const offer =
        'Pengingat itu sudah terhapus. Kalau mau, aku bisa buat ulang untuk besok, Rabu 16 September, jam 9 malam.';

      expect(continuesProductContext(text, offer)).toBe(true);
      expect(strictScopeReply(text, 'id-ID', false, true)).toBeUndefined();
    },
  );

  it('does not treat new work as accepting an offer', () => {
    expect(continuesProductContext('buatin puisi dong', agendaReply)).toBe(false);
  });

  it('does not reopen chat after a scope refusal', () => {
    const refusal =
      'Itu di luar yang aku kerjakan. Aku hanya mengelola pengingat, tugas, acara, catatan, agenda, dan file kamu.';

    expect(continuesProductContext('bukannya begitu?', refusal)).toBe(false);
  });

  it('does not treat unrelated chat as an agenda follow-up', () => {
    expect(continuesProductContext('mau curhat dong', agendaReply)).toBe(false);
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
      'Jam berapa kamu mau aku ingetin?',
    );
    expect(reminderTimeQuestion('en-US', 'ringkas')).toBe(
      'What time should I set the reminder for?',
    );
  });
});


describe('personal document retrieval regression', () => {
  it.each([
    'bisa kirim ktp gua ga?',
    'kirimin ktp gua dong',
    'cariin ktp muji dong',
    'kirim file ktp dong',
    'oke kirimin ktpku dong',
    'carikan paspor saya',
  ])('routes retrieval through product tools: %s', text => {
    expect(strictScopeReply(text, 'id')).toBeUndefined();
    expect(requiresDataLookupTool(text)).toBe(true);
    expect(isConversationClose(text)).toBe(false);
  });
  it('keeps unrelated chat outside the product scope', () => {
    expect(strictScopeReply('kirimin resep nasi goreng dong', 'id')).toContain('di luar');
  });
});

describe('isSilentAcknowledgement', () => {
  it('stays silent only for bare ok/sip/👍', () => {
    for (const text of ['ok', 'oke', 'sip', 'siap', '👍', 'mantap', 'Oke!']) expect(isSilentAcknowledgement(text)).toBe(true);
    for (const text of ['makasih ya', 'ok makasih', 'oke, besok jam 9']) expect(isSilentAcknowledgement(text)).toBe(false);
  });
});
