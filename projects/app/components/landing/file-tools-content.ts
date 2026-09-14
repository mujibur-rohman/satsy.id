import {
  ArrowDownToLineIcon,
  FilesIcon,
  ImageIcon,
  PaperclipIcon,
  type LucideIcon,
} from "lucide-react"

import type { PhoneMockup } from "@/components/landing/phone-preview"
import type { MascotPose } from "@/components/mascot"

type Translate = (indonesian: string, english: string) => string

export type FileTool = {
  id: string
  icon: LucideIcon
  mascot: MascotPose
  mockup: PhoneMockup
  available: boolean
  label: string
  title: string
  body: string
  /** Isi mockup HP, ditulis ulang sebagai teks supaya jelas apa yang terjadi. */
  steps: { from: "user" | "satsy"; text: string }[]
  alt: string
}

export function fileTools(t: Translate): FileTool[] {
  return [
    {
      id: "minta-file",
      icon: PaperclipIcon,
      mascot: "searching",
      mockup: "files",
      available: true,
      label: t("Minta file", "Find files"),
      title: t(
        "Lupa naruh di mana? Satsy ingat.",
        "Forgot where it is? Satsy remembers."
      ),
      body: t(
        "Proposal kemarin, kontrak bulan lalu, atau dokumen penting. Tanya pakai bahasa kamu, tanpa membongkar riwayat chat.",
        "Yesterday's proposal, last month's contract, or an important document. Ask in your own words without digging through old chats."
      ),
      steps: [
        {
          from: "user",
          text: t(
            "“Satsy, minta file proposal kemarin dong”",
            "“Satsy, send me yesterday's proposal”"
          ),
        },
        {
          from: "satsy",
          text: t(
            "Mengirim Proposal proyek.pdf (8 halaman)",
            "Sends Proposal proyek.pdf (8 pages)"
          ),
        },
      ],
      alt: t(
        "Mockup HP: kamu minta file proposal kemarin, lalu Satsy mengirim Proposal proyek.pdf.",
        "Phone mockup in Indonesian: you ask for yesterday's proposal and Satsy sends Proposal proyek.pdf."
      ),
    },
    {
      id: "minta-foto",
      icon: ImageIcon,
      mascot: "photos",
      mockup: "photos",
      available: true,
      label: t("Minta foto", "Find photos"),
      title: t(
        "Foto yang dicari, tanpa scroll galeri.",
        "Your photos, without the endless scrolling."
      ),
      body: t(
        "Titip foto ke Satsy, lalu minta lagi saat dibutuhkan. Dari kenangan liburan sampai foto struk.",
        "Save photos with Satsy and ask for them when you need them. From holiday memories to receipts."
      ),
      steps: [
        {
          from: "user",
          text: t(
            "“Minta foto liburan di Bali dong”",
            "“Send me my Bali holiday photo”"
          ),
        },
        {
          from: "satsy",
          text: t("Mengirim Liburan Bali.jpg", "Sends Liburan Bali.jpg"),
        },
        {
          from: "user",
          text: t(
            "“Simpan di folder liburan ya”",
            "“Put it in my holiday folder”"
          ),
        },
        {
          from: "satsy",
          text: t(
            "Memindahkan fotonya ke folder Liburan",
            "Moves the photo into the holiday folder"
          ),
        },
      ],
      alt: t(
        "Mockup HP: Satsy mengirim foto liburan Bali lalu menyimpannya di folder Liburan.",
        "Phone mockup in Indonesian: Satsy sends a Bali holiday photo and saves it in a holiday folder."
      ),
    },
    {
      id: "pdf-tools",
      icon: FilesIcon,
      mascot: "pdf",
      mockup: "pdf",
      available: false,
      label: "PDF tools",
      title: t("Urus PDF sambil chatan.", "Sort out PDFs in your chat."),
      body: t(
        "Gabungkan dokumen, kompres ukuran file, atau ubah foto jadi PDF. Kirim bahannya, lalu bilang mau diapain.",
        "Merge documents, compress files, or turn photos into PDFs. Send your files and say what you need."
      ),
      steps: [
        {
          from: "user",
          text: t(
            "Kirim dua PDF: “Gabungin ya”",
            "Sends two PDFs: “Merge these”"
          ),
        },
        {
          from: "satsy",
          text: t(
            "Mengirim Proposal lengkap.pdf (12 halaman)",
            "Sends Proposal lengkap.pdf (12 pages)"
          ),
        },
        {
          from: "user",
          text: t("“Kompres juga biar kecil”", "“Compress it too”"),
        },
        {
          from: "satsy",
          text: t(
            "Mengirim Proposal ringkas.pdf (840 KB)",
            "Sends Proposal ringkas.pdf (840 KB)"
          ),
        },
      ],
      alt: t(
        "Konsep PDF tools: dua PDF digabung lalu dikompres menjadi Proposal ringkas.pdf.",
        "PDF tools concept in Indonesian: two PDFs are merged and compressed into Proposal ringkas.pdf."
      ),
    },
    {
      id: "downloader",
      icon: ArrowDownToLineIcon,
      mascot: "downloading",
      mockup: "downloader",
      available: false,
      label: "Downloader",
      title: t(
        "Kirim link. Simpan videonya.",
        "Send the link. Save the video."
      ),
      body: t(
        "Video TikTok atau Instagram Reels yang ingin disimpan? Kirim link ke Satsy, lalu terima videonya di percakapan yang sama.",
        "Want to save a TikTok video or Instagram Reel? Send Satsy the link and receive the video in the same conversation."
      ),
      steps: [
        {
          from: "user",
          text: t(
            "Kirim link TikTok: “Download ya”",
            "Sends a TikTok link: “Download this”"
          ),
        },
        {
          from: "satsy",
          text: t("Mengirim Resep kopi susu.mp4", "Sends Resep kopi susu.mp4"),
        },
        {
          from: "user",
          text: t(
            "“Kalau Instagram Reels juga bisa?”",
            "“Does Instagram Reels work too?”"
          ),
        },
        {
          from: "satsy",
          text: t(
            "“Bisa. Kirim link Reels-nya ke sini.”",
            "“Yes. Send the Reels link here.”"
          ),
        },
      ],
      alt: t(
        "Konsep downloader: Satsy mengirim video resep kopi dari link TikTok.",
        "Downloader concept in Indonesian: Satsy sends a coffee recipe video from a TikTok link."
      ),
    },
  ]
}
