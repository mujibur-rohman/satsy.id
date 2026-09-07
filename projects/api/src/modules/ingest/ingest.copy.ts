import { MAX_AUDIO_SECONDS } from './media.js';

/**
 * What satsy says when a voice note does not become text. Indonesian, like
 * every other line a user reads.
 *
 * F02 §11 sets the rule these follow: when speech-to-text fails, ask for it to
 * be typed — never guess at what was said. And each one says what to do next,
 * because a message that only reports a failure leaves the capture lost, which
 * is the one number F02 §12 wants at zero.
 */
export const INGEST_COPY = {
  transcriptionFailed:
    'Suaranya nggak kedengeran jelas di aku. Boleh ketik aja isinya?',

  timedOut:
    'Voice note kamu kelamaan aku prosesnya. Coba kirim ulang, atau ketik aja isinya ya.',

  tooLong: `Voice note-nya kepanjangan buat aku dengerin (maksimal ${Math.round(
    MAX_AUDIO_SECONDS / 60,
  )} menit). Boleh dipecah jadi beberapa, atau ketik poin-poinnya?`,

  tooLarge:
    'File suaranya kegedean buat aku proses. Boleh kirim yang lebih pendek, atau ketik aja isinya?',

  quota:
    'Kuota voice note kamu bulan ini udah habis. Ketik aja dulu ya — atau upgrade ke Pro biar aku bisa dengerin lagi.',

  unavailable:
    'Aku lagi belum bisa dengerin voice note. Ketik aja dulu isinya ya.',

  /** Photos. Same rule as speech: say what to do next, never guess at the content. */
  imageUnreadable:
    'Gambarnya nggak kebaca jelas di aku. Boleh kirim ulang yang lebih terang, atau ketik poin pentingnya?',

  imageTooLarge:
    'Fotonya kegedean buat aku proses. Boleh kirim versi yang lebih kecil, atau ketik isinya?',

  imageUnsupported:
    'Format gambarnya belum bisa aku baca. Coba kirim sebagai foto biasa (JPG atau PNG) ya.',

  imageQuota:
    'Kuota baca foto kamu bulan ini udah habis. Ketik aja dulu isinya — atau upgrade ke Pro.',

  imageUnavailable: 'Aku lagi belum bisa baca foto. Ketik aja dulu isinya ya.',

  /**
   * F07 §5 and §6: the refusal says what to do next, and what satsy can do to
   * help — the largest files are one question away on the Berkas page.
   */
  storageFull:
    'Penyimpanan filemu udah penuh. Aku masih bisa baca isinya, tapi filenya nggak kesimpen. ' +
    'Hapus beberapa file paling besar di dashboard dulu ya.',
} as const;
