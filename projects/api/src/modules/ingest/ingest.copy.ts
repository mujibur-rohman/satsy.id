import { isEnglishLocale } from '../../common/types/locale.type.js';
import { MAX_AUDIO_SECONDS } from './media.js';

const maximumMinutes = Math.round(MAX_AUDIO_SECONDS / 60);

export const INGEST_COPY = {
  contentRequestRefused:
    'Maaf, melihat atau menjawab isi file dan foto yang baru dikirim bukan tugas aku. Aku bisa menyimpan file dan mencarikan file yang sudah kamu simpan. File ini tidak aku simpan.',
  transcriptionFailed:
    'Suaranya nggak kedengeran jelas di aku. Boleh ketik aja isinya?',
  timedOut:
    'Voice note kamu kelamaan aku prosesnya. Coba kirim ulang, atau ketik aja isinya ya.',
  imageTimedOut:
    'Foto kamu kelamaan aku prosesnya. Coba kirim ulang, atau ketik poin pentingnya ya.',
  fileTimedOut:
    'File kamu kelamaan aku prosesnya. Coba kirim ulang, atau ketik poin pentingnya ya.',
  tooLong: `Voice note-nya kepanjangan buat aku dengerin (maksimal ${maximumMinutes} menit). Boleh dipecah jadi beberapa, atau ketik poin-poinnya?`,
  tooLarge:
    'File suaranya kegedean buat aku proses. Boleh kirim yang lebih pendek, atau ketik aja isinya?',
  energy:
    'Energy kamu udah habis, jadi voice note ini belum bisa aku dengerin. Cek Pengaturan > Energy buat lihat kapan terisi lagi, atau upgrade paket biar bisa lanjut sekarang.',
  unavailable:
    'Aku lagi belum bisa dengerin voice note. Ketik aja dulu isinya ya.',
  imageUnreadable:
    'Gambarnya nggak kebaca jelas di aku. Boleh kirim ulang yang lebih terang, atau ketik poin pentingnya?',
  imageTooLarge:
    'Foto ini lebih dari 10 MB, jadi tidak aku simpan. Unggah lewat web Satsy di menu File (maksimal 50 MB).',
  documentTooLarge:
    'File ini lebih dari 10 MB, jadi tidak aku simpan. Unggah lewat web Satsy di menu File (maksimal 50 MB).',
  imageUnsupported:
    'Format gambarnya belum bisa aku baca. Coba kirim sebagai foto biasa (JPG atau PNG) ya.',
  fileEnergy:
    'Energy kamu udah habis, jadi file ini belum bisa aku baca. Cek Pengaturan > Energy buat lihat kapan terisi lagi, atau upgrade paket biar bisa lanjut sekarang.',
  imageUnavailable: 'Aku lagi belum bisa baca foto. Ketik aja dulu isinya ya.',
  storageFull:
    'Penyimpanan filemu udah penuh. Hapus beberapa file paling besar di dashboard dulu, baru kirim lagi ya.',
} as const;

export type IngestCopy = { [Key in keyof typeof INGEST_COPY]: string };

export const INGEST_COPY_EN: IngestCopy = {
  contentRequestRefused:
    "Sorry, I can't inspect or answer questions about a newly sent file or photo. I can save files and find files you've saved. I didn't save this one.",
  transcriptionFailed:
    "I couldn't hear that voice note clearly. Could you type what it says?",
  timedOut:
    'That voice note took too long to process. Send it again or type its contents.',
  imageTimedOut:
    'That image took too long to process. Send it again or type the important details.',
  fileTimedOut:
    'That file took too long to process. Send it again or type the important details.',
  tooLong: `That voice note is too long for me to process (maximum ${maximumMinutes} minutes). Split it into shorter parts or type the key points.`,
  tooLarge:
    'That audio file is too large to process. Send a shorter version or type its contents.',
  energy:
    "You're out of energy, so I can't listen to this voice note yet. Check Settings > Energy to see when it refills, or upgrade your plan to keep going now.",
  unavailable:
    "I can't process voice notes right now. Please type its contents for now.",
  imageUnreadable:
    "I couldn't read that image clearly. Send a brighter copy or type the important details.",
  imageTooLarge:
    "This photo is over 10 MB, so I didn't save it. Upload it through Files on the Satsy website (up to 50 MB).",
  documentTooLarge:
    "This file is over 10 MB, so I didn't save it. Upload it through Files on the Satsy website (up to 50 MB).",
  imageUnsupported:
    "I can't read that image format yet. Send it as a regular JPG or PNG image.",
  fileEnergy:
    "You're out of energy, so I can't read this file yet. Check Settings > Energy to see when it refills, or upgrade your plan to keep going now.",
  imageUnavailable:
    "I can't read images right now. Please type its contents for now.",
  storageFull:
    'Your file storage is full. Delete some of your largest files from the dashboard, then send this again.',
};

export function ingestCopy(locale: string | undefined): IngestCopy {
  return isEnglishLocale(locale) ? INGEST_COPY_EN : INGEST_COPY;
}
