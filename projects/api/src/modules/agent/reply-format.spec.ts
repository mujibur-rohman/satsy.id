import { describe, expect, it } from 'vitest';
import { asksForAll, tidyReplyFormat } from './reply-format.js';

describe('tidyReplyFormat', () => {
  it('turns "1)" and bullet runs into numbered items', () => {
    expect(tidyReplyFormat('*Tugas*\n\n1) A — 10.00\n2) B — 11.00')).toBe('*Tugas*\n\n1. A — 10.00\n2. B — 11.00');
    expect(tidyReplyFormat('*Tugas*\n\n• A — 10.00\n• B — 11.00')).toBe('*Tugas*\n\n1. A — 10.00\n2. B — 11.00');
  });

  it('leaves a single dash line alone', () => {
    expect(tidyReplyFormat('Catatan:\n- satu saja')).toBe('Catatan:\n- satu saja');
  });

  it('writes Indonesian clocks with a dot but keeps URLs and English untouched', () => {
    expect(tidyReplyFormat('Besok 09:00 sampai 17:30.')).toBe('Besok 09.00 sampai 17.30.');
    expect(tidyReplyFormat('https://meet.example/10:30')).toBe('https://meet.example/10:30');
    expect(tidyReplyFormat('Tomorrow 9:00', { locale: 'en-US' })).toBe('Tomorrow 9:00');
  });

  it('promotes a short intro ending in ":" to the list heading', () => {
    expect(tidyReplyFormat('Weekend ini ada dua acara:\n1) Sabtu — 10:00\n2) Minggu — 15:00'))
      .toBe('*Weekend ini ada dua acara*\n\n1. Sabtu — 10.00\n2. Minggu — 15.00');
  });

  it('pages a long list to 7 and states the total unless everything was asked for', () => {
    const list = Array.from({ length: 12 }, (_, i) => `${i + 1}. Tugas ${i + 1} — 0${i % 9}.00`).join('\n');
    const paged = tidyReplyFormat(`*Tugas*\n\n${list}\n\nMau aku atur?`);
    expect(paged.match(/^\d+\. /gmu)).toHaveLength(7);
    expect(paged).toContain('Menampilkan 7 dari 12');
    expect(paged).toContain('Mau aku atur?');
    expect(tidyReplyFormat(`*Tugas*\n\n${list}`, { showAll: true }).match(/^\d+\. /gmu)).toHaveLength(12);
  });
});

describe('asksForAll', () => {
  it('recognises all/rest/explicit counts but not a plain "apa aja"', () => {
    expect(asksForAll('tampilin semua pengingat gue')).toBe(true);
    expect(asksForAll('lanjut, sisanya')).toBe(true);
    expect(asksForAll('10 tugas apa aja')).toBe(true);
    expect(asksForAll('tugas gue apa aja')).toBe(false);
  });
});

describe('tidyReplyFormat card cleanup', () => {
  it('unbolds the item name and drops a repeated label inside a field', () => {
    expect(tidyReplyFormat('*📝 Catatan tersimpan*\n\n*Nomor rekening BCA*\n📄 Isi: Nomor rekening BCA: ••••7890'))
      .toBe('*📝 Catatan tersimpan*\n\nNomor rekening BCA\n📄 Isi: ••••7890');
  });
});

describe('tidyReplyFormat nested bold heading', () => {
  it('keeps a heading with an inner bold word as one bold line', () => {
    expect(tidyReplyFormat('*Ada dua tugas *Laporan* yang belum selesai*\n\n1. Laporan — 17.00\n2. Laporan — 18.00'))
      .toBe('*Ada dua tugas Laporan yang belum selesai*\n\n1. Laporan — 17.00\n2. Laporan — 18.00');
  });
});
