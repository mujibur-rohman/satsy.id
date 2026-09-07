import { describe, expect, it } from 'vitest';
import { detectSensitive } from './sensitive.js';

const reasonOf = (text: string) => detectSensitive(text)?.reason ?? null;

describe('detectSensitive', () => {
  describe('locks what F07 §4 lists', () => {
    it('a bank account, the example from the spec', () => {
      expect(reasonOf('simpen nomor rekening BCA aku 1234567890')).toBe(
        'bank_account',
      );
    });

    it('a NIK, even with no word saying so', () => {
      // 3175 (Jakarta Timur) · 20-08-1990 · 0001. A real-shaped NIK.
      expect(reasonOf('3175062008900001')).toBe('nik');
    });

    it('a NIK spaced out the way people copy it off a card', () => {
      expect(reasonOf('KTP: 3175 0620 0890 0001')).toBe('nik');
    });

    it('a card number, by Luhn rather than by length', () => {
      expect(reasonOf('kartu kredit 4539 5789 0080 5726')).toBe('card');
    });

    it('a password', () => {
      expect(reasonOf('password wifi rumah: kucingoren2024')).toBe(
        'credential',
      );
    });

    it('an NPWP', () => {
      expect(reasonOf('npwp perusahaan 09.254.294.3-407.000')).toBe('npwp');
    });

    it('a passport number', () => {
      expect(reasonOf('paspor aku C1234567 berlaku sampai 2029')).toBe(
        'passport',
      );
    });

    it('a medical record', () => {
      expect(reasonOf('hasil lab kolesterol 240, kontrol lagi bulan depan')).toBe(
        'medical',
      );
    });

    it('anything the user simply called secret', () => {
      expect(reasonOf('alamat rumah mama, ini rahasia ya')).toBe('asked');
    });
  });

  /**
   * F07 §9 asks for a bias towards locking, not for locking everything. These
   * are the ordinary notes that share a shape with a secret — if any of them
   * starts coming back non-null, the vault has become a place notes go to die.
   */
  describe('leaves ordinary notes alone', () => {
    it.each([
      'ingetin besok jam 9 meeting sama Budi',
      'beli galon sama kopi',
      'tagihan listrik Rp385.000 jatuh tempo 20 September 2026',
      'nomor antrian 0821 di puskesmas',
      'alamat kantor klien di Jl. Sudirman No. 52',
      'rapat pindah ke 14.30, ruang 3',
    ])('%s', (text) => {
      expect(detectSensitive(text)).toBeNull();
    });
  });

  it('says nothing about empty text', () => {
    expect(detectSensitive('   ')).toBeNull();
  });

  /**
   * A NIK and a card number are both sixteen digits, and roughly one NIK in
   * ten passes the Luhn check by accident. Calling somebody's identity number
   * a credit card in a confirmation would read as satsy not knowing what it
   * just saw.
   */
  it('prefers NIK over card for sixteen digits that could be either', () => {
    expect(reasonOf('nik saya 3175062008900001')).toBe('nik');
  });
});
