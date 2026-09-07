import { SENSITIVE_LABELS, type SensitiveReason } from './sensitive.js';

/**
 * What a person reads about the vault. Indonesian, like every other line that
 * leaves the system towards a user.
 *
 * The tone rule of F07 §4: an automatic marking is never silent, and it always
 * arrives with the way out attached. Locking something the user did not ask to
 * lock is only acceptable while undoing it costs one tap.
 */
export const VAULT_COPY = {
  notConfigured:
    'Brankasnya lagi nggak bisa dipakai di sini. Aku nggak mau nyimpen data sensitif tanpa penguncinya.',

  contentRequired: 'Isi brankasnya kosong.',

  undecryptable:
    'Isinya nggak bisa aku buka. Ini masalah di sisi aku, bukan datamu — datanya masih utuh.',

  /** After a deliberate "ini rahasia ya". */
  stored: '🔒 Tersimpan di brankas.',

  /**
   * After satsy decided by itself. Says what it saw, so the user can judge
   * whether the guess was right without opening anything.
   */
  autoStored: (reason: SensitiveReason): string =>
    reason === 'asked'
      ? '🔒 Aku simpan di brankas ya, sesuai yang kamu bilang.'
      : `🔒 Ini kelihatannya ${SENSITIVE_LABELS[reason]}, jadi aku simpan di brankas.`,

  /** The one-tap correction that makes erring towards the vault acceptable. */
  undoAction: 'Bukan, biasa aja',

  /** What the vault promises, and what it does not — F07 §4, honestly. */
  honesty:
    'Isi brankas dienkripsi terpisah dan nggak ikut kebaca waktu aku nyari hal lain. ' +
    'Tapi ini bukan enkripsi ujung ke ujung: kalau kamu nanya isinya, isinya tetap ' +
    'aku proses buat jawab.',

  empty: 'Brankasmu masih kosong.',

  /** Storage, F07 §5. */
  storageFullPro:
    'Penyimpanan lampiranmu udah penuh. Hapus beberapa file yang paling besar dulu ya — ' +
    'aku bisa tunjukin daftarnya.',

  storageFree:
    'Nyimpen file permanen cuma ada di paket Pro. Isinya tetap aku baca dan aku ingat, ' +
    'tapi filenya nggak aku simpan.',
} as const;
