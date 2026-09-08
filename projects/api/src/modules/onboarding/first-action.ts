import { isEnglishLocale } from '../../common/types/locale.type.js';
import type { OnboardingNeed, Persona } from '../../database/entities/index.js';
import { gatewayCopy } from '../gateway/gateway.copy.js';

/** First selected need gets one concrete invitation, instead of a questionnaire in chat. */
export function firstActionWelcome(
  locale: string | undefined,
  persona: Persona,
  needs: OnboardingNeed[] = [],
  mediaAvailable = true,
): string {
  const welcome = gatewayCopy(locale).welcome(persona);
  const need = needs[0];
  if (!need) return welcome;
  const english = isEnglishLocale(locale);
  const formal = persona === 'ringkas';
  const examples: Record<OnboardingNeed, string> = english
    ? {
        reminders:
          'Try your first reminder: “Remind me tomorrow at 9 AM to check my schedule.”',
        tasks:
          'Send one task you want to finish. For example: “Add a task to finish my report tomorrow.”',
        notes:
          'Send one thing you want to remember. For example: “Save a note: the meeting room is on the second floor.”',
        files: mediaAvailable
          ? 'Send a document you often look for. Later, just ask “Send my document” and I’ll retrieve the original file.'
          : 'File uploads are available on Pro or Max. For now, try a note: “My report is in the Work folder.”',
      }
    : {
        reminders: formal
          ? 'Coba pengingat pertama Anda: “Ingatkan besok jam 9 pagi untuk cek jadwal.”'
          : 'Coba satu pengingat dulu: “Ingetin besok jam 9 pagi buat cek jadwal.”',
        tasks: formal
          ? 'Kirim satu tugas yang ingin Anda selesaikan. Misalnya: “Buat tugas selesaikan report besok.”'
          : 'Kirim satu tugas yang mau kamu beresin. Misalnya: “Buat tugas selesaikan report besok.”',
        notes: formal
          ? 'Kirim satu hal yang ingin Anda ingat. Misalnya: “Catat: ruang rapat ada di lantai dua.”'
          : 'Ada hal kecil yang perlu diingat? Coba: “Catat: ruang rapat ada di lantai dua.”',
        files: mediaAvailable
          ? formal
            ? 'Kirim satu dokumen yang sering Anda cari. Nanti cukup bilang “kirim dokumen saya”, saya ambilkan file aslinya.'
            : 'Kirim satu dokumen yang sering kamu cari. Nanti tinggal bilang “kirim dokumen saya”, aku ambilkan file aslinya.'
          : 'Unggah file tersedia di Pro atau Max. Untuk sekarang, coba simpan catatan: “Report saya ada di folder Kerja.”',
      };
  return `${welcome.split('\n')[0]}\n\n${examples[need] ?? ''}`;
}
