import { isEnglishLocale } from '../../common/types/locale.type.js';
import { SENSITIVE_LABELS, type SensitiveReason } from './sensitive.js';

const SENSITIVE_LABELS_EN: Record<SensitiveReason, string> = {
  asked: 'sensitive information',
  credential: 'a password or access code',
  nik: 'a national identity number',
  card: 'a payment card number',
  npwp: 'a tax number',
  bank_account: 'a bank account number',
  passport: 'a passport number',
  medical: 'medical information',
};

export const VAULT_COPY = {
  notConfigured:
    'Brankasnya lagi nggak bisa dipakai di sini. Aku nggak mau nyimpen data sensitif tanpa penguncinya.',
  contentRequired: 'Isi brankasnya kosong.',
  undecryptable:
    'Isinya nggak bisa aku buka. Ini masalah di sisi aku, bukan datamu — datanya masih utuh.',
  stored: '🔒 Tersimpan di brankas.',
  autoStored: (reason: SensitiveReason): string =>
    reason === 'asked'
      ? '🔒 Aku simpan di brankas ya, sesuai yang kamu bilang.'
      : `🔒 Ini kelihatannya ${SENSITIVE_LABELS[reason]}, jadi aku simpan di brankas.`,
  undoAction: 'Bukan, biasa aja',
  honesty:
    'Isi brankas dienkripsi terpisah dan nggak ikut kebaca waktu aku nyari hal lain. Tapi ini bukan enkripsi ujung ke ujung: kalau kamu nanya isinya, isinya tetap aku proses buat jawab.',
  empty: 'Brankasmu masih kosong.',
  untitled: 'Tanpa judul',
  sensitiveNote: 'Isi ini sensitif. Sebutkan hanya yang ditanyakan.',
  storageFullPro:
    'Penyimpanan lampiranmu udah penuh. Hapus beberapa file yang paling besar dulu ya — aku bisa tunjukin daftarnya.',
  storageFree:
    'Nyimpen file permanen cuma ada di paket Pro. Isinya tetap aku baca dan aku ingat, tapi filenya nggak aku simpan.',
} as const;

export type VaultCopy = {
  [Key in keyof typeof VAULT_COPY]: (typeof VAULT_COPY)[Key] extends (
    ...args: infer Args
  ) => string
    ? (...args: Args) => string
    : string;
};

export const VAULT_COPY_EN: VaultCopy = {
  notConfigured:
    "The vault isn't available on this server. I won't store sensitive information without its encryption key.",
  contentRequired: 'Vault content cannot be empty.',
  undecryptable:
    "I can't open this entry. The problem is on my side, not with your data — the stored data is still intact.",
  stored: '🔒 Saved in your vault.',
  autoStored: (reason: SensitiveReason): string =>
    reason === 'asked'
      ? '🔒 I saved it in your vault as requested.'
      : `🔒 This looks like ${SENSITIVE_LABELS_EN[reason]}, so I saved it in your vault.`,
  undoAction: 'No, keep it as a regular note',
  honesty:
    'Vault contents are encrypted separately and excluded from ordinary search. This is not end-to-end encryption: when you ask about an entry, satsy still processes it to answer.',
  empty: 'Your vault is empty.',
  untitled: 'Untitled',
  sensitiveNote:
    'This content is sensitive. Mention only what the user explicitly asked for.',
  storageFullPro:
    'Your attachment storage is full. Delete some of your largest files first — I can show you the list.',
  storageFree:
    'Permanent file storage is available on Pro. I can still read and remember the contents, but I won’t keep the original file.',
};

export function vaultCopy(locale: string | undefined): VaultCopy {
  return isEnglishLocale(locale) ? VAULT_COPY_EN : VAULT_COPY;
}
