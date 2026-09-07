import { isEnglishLocale } from '../../common/types/locale.type.js';
import { MAX_AUDIO_SECONDS } from './media.js';

const maximumMinutes = Math.round(MAX_AUDIO_SECONDS / 60);

export const INGEST_COPY = {
  transcriptionFailed:
    'Suaranya nggak kedengeran jelas di aku. Boleh ketik aja isinya?',
  timedOut:
    'Voice note kamu kelamaan aku prosesnya. Coba kirim ulang, atau ketik aja isinya ya.',
  tooLong: `Voice note-nya kepanjangan buat aku dengerin (maksimal ${maximumMinutes} menit). Boleh dipecah jadi beberapa, atau ketik poin-poinnya?`,
  tooLarge:
    'File suaranya kegedean buat aku proses. Boleh kirim yang lebih pendek, atau ketik aja isinya?',
  quota:
    'Kuota voice note kamu bulan ini udah habis. Ketik aja dulu ya — atau upgrade ke Pro biar aku bisa dengerin lagi.',
  unavailable:
    'Aku lagi belum bisa dengerin voice note. Ketik aja dulu isinya ya.',
  imageUnreadable:
    'Gambarnya nggak kebaca jelas di aku. Boleh kirim ulang yang lebih terang, atau ketik poin pentingnya?',
  imageTooLarge:
    'Fotonya kegedean buat aku proses. Boleh kirim versi yang lebih kecil, atau ketik isinya?',
  imageUnsupported:
    'Format gambarnya belum bisa aku baca. Coba kirim sebagai foto biasa (JPG atau PNG) ya.',
  imageQuota:
    'Kuota baca foto kamu bulan ini udah habis. Ketik aja dulu isinya — atau upgrade ke Pro.',
  imageUnavailable: 'Aku lagi belum bisa baca foto. Ketik aja dulu isinya ya.',
  storageFull:
    'Penyimpanan filemu udah penuh. Hapus beberapa file paling besar di dashboard dulu, baru kirim lagi ya.',
  voiceNeedsPro:
    'Voice note ada di paket Pro dan Max. Ketik aja isinya, aku tetap catat kok.',
  fileNeedsPro:
    'Kirim file ada di paket Pro dan Max. Ketik aja poin pentingnya, atau upgrade biar aku bisa baca dan simpen filenya.',
} as const;

export type IngestCopy = { [Key in keyof typeof INGEST_COPY]: string };

export const INGEST_COPY_EN: IngestCopy = {
  transcriptionFailed:
    "I couldn't hear that voice note clearly. Could you type what it says?",
  timedOut:
    'That voice note took too long to process. Send it again or type its contents.',
  tooLong: `That voice note is too long for me to process (maximum ${maximumMinutes} minutes). Split it into shorter parts or type the key points.`,
  tooLarge:
    'That audio file is too large to process. Send a shorter version or type its contents.',
  quota:
    'Your voice-note allowance for this month is used up. Type it for now, or upgrade to Pro for more transcription.',
  unavailable:
    "I can't process voice notes right now. Please type its contents for now.",
  imageUnreadable:
    "I couldn't read that image clearly. Send a brighter copy or type the important details.",
  imageTooLarge:
    'That image is too large to process. Send a smaller version or type its contents.',
  imageUnsupported:
    "I can't read that image format yet. Send it as a regular JPG or PNG image.",
  imageQuota:
    'Your image-reading allowance for this month is used up. Type its contents for now, or upgrade to Pro.',
  imageUnavailable:
    "I can't read images right now. Please type its contents for now.",
  storageFull:
    'Your file storage is full. Delete some of your largest files from the dashboard, then send this again.',
  voiceNeedsPro:
    'Voice notes are on Pro and Max. Type it out instead — I will still write it down.',
  fileNeedsPro:
    'Sending files is on Pro and Max. Type the key points, or upgrade so I can read and keep the file.',
};

export function ingestCopy(locale: string | undefined): IngestCopy {
  return isEnglishLocale(locale) ? INGEST_COPY_EN : INGEST_COPY;
}
