import {
  BellRingIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronDownIcon,
  FileTextIcon,
  FolderOpenIcon,
  ListTodoIcon,
  NotebookPenIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react"

import { translate, type SupportedLocale } from "@/lib/i18n"

type Feature = {
  icon: LucideIcon
  title: string
  summary: string
  detail: string
  message: string
  reply: string
  replyAttachment?: string
  benefits: [string, string]
}

export function LandingMobileFeatures({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const features: Feature[] = [
    {
      icon: BellRingIcon,
      title: t("Pengingat", "Reminders"),
      summary: t(
        "Titip jadwal, diingatkan lewat chat.",
        "Set a time, get a reminder in chat."
      ),
      detail: t(
        "Sekali saja atau berulang, Satsy akan mengingatkan pada waktu yang kamu pilih.",
        "One time or recurring, Satsy reminds you when you choose."
      ),
      message: t(
        "Ingetin bayar internet tiap tanggal 5 jam 9 pagi",
        "Remind me to pay for internet every 5th at 9 AM"
      ),
      reply: t(
        "Siap, aku ingatkan setiap tanggal 5 pukul 09.00.",
        "Got it. I’ll remind you every 5th at 9 AM."
      ),
      benefits: [
        t("Bisa berulang otomatis", "Can repeat automatically"),
        t("Waktunya bisa digeser", "Easy to reschedule"),
      ],
    },
    {
      icon: WalletIcon,
      title: t("Keuangan", "Finances"),
      summary: t(
        "Catat pengeluaran dan lihat laporannya.",
        "Track spending and see your report."
      ),
      detail: t(
        "Transaksi dari chat langsung masuk ke ringkasan keuangan dan anggaranmu.",
        "Transactions from chat appear in your financial summary and budget."
      ),
      message: t(
        "Catat makan siang 35 ribu, pakai GoPay",
        "Record lunch for Rp35,000, paid with GoPay"
      ),
      reply: t(
        "Tercatat: makan siang Rp35.000 · Makanan · GoPay.",
        "Recorded: lunch Rp35,000 · Food · GoPay."
      ),
      benefits: [
        t("Transaksi dikelompokkan", "Transactions are categorized"),
        t("Anggaran dan laporan terlihat", "See budgets and reports"),
      ],
    },
    {
      icon: CalendarDaysIcon,
      title: t("Acara & kalender", "Events & calendar"),
      summary: t(
        "Buat agenda dari satu pesan.",
        "Create an event from one message."
      ),
      detail: t(
        "Atur acara lewat chat dan sinkronkan dengan Google Calendar.",
        "Manage events in chat and sync with Google Calendar."
      ),
      message: t(
        "Jadwalkan meeting klien Kamis jam 3 sore",
        "Schedule a client meeting Thursday at 3 PM"
      ),
      reply: t(
        "Oke, meeting klien masuk agenda Kamis pukul 15.00.",
        "Done. Client meeting is on Thursday at 3 PM."
      ),
      benefits: [
        t("Cek jadwal lewat chat", "Check your schedule in chat"),
        t("Sinkron Google Calendar", "Sync Google Calendar"),
      ],
    },
    {
      icon: ListTodoIcon,
      title: t("Tugas", "Tasks"),
      summary: t(
        "Ubah obrolan jadi daftar tugas.",
        "Turn a chat into a task list."
      ),
      detail: t(
        "Simpan tugas lewat chat, lalu pantau perkembangannya di dashboard.",
        "Save tasks in chat, then track them in your dashboard."
      ),
      message: t(
        "Tambah tugas review proposal besok",
        "Add a task to review the proposal tomorrow"
      ),
      reply: t(
        "Siap, tugas review proposal sudah ditambahkan.",
        "Done. Review proposal has been added to your tasks."
      ),
      benefits: [
        t("Atur prioritas dan tenggat", "Set priority and due dates"),
        t("Geser tugas di papan", "Move tasks across the board"),
      ],
    },
    {
      icon: FolderOpenIcon,
      title: t("File & foto", "Files & photos"),
      summary: t(
        "Simpan sekali, minta lagi saat perlu.",
        "Save it once, ask for it later."
      ),
      detail: t(
        "Kirim dokumen atau foto ke Satsy dan temukan lagi tanpa menggulir chat lama.",
        "Send Satsy a file or photo and find it without scrolling through old chats."
      ),
      message: t(
        "Tolong kirim lagi file proposal kemarin",
        "Can you send me yesterday’s proposal file?"
      ),
      reply: t(
        "Ketemu: Proposal Brand Kopi.pdf di folder Proyek Klien. Ini filenya.",
        "Found: Coffee Brand Proposal.pdf in Client Projects. Here’s the file."
      ),
      replyAttachment: t(
        "Proposal Brand Kopi.pdf",
        "Coffee Brand Proposal.pdf"
      ),
      benefits: [
        t("Simpan dalam folder", "Organize into folders"),
        t("Cari berdasarkan konteks", "Search by context"),
      ],
    },
    {
      icon: NotebookPenIcon,
      title: t("Catatan", "Notes"),
      summary: t(
        "Detail penting mudah ditemukan lagi.",
        "Find important details again easily."
      ),
      detail: t(
        "Simpan informasi seperti nomor rekening, lalu tanyakan kembali kapan pun.",
        "Save details such as account numbers, then ask for them whenever you need them."
      ),
      message: t(
        "Nomor rekening yang kusimpan kemarin berapa?",
        "What account number did I save yesterday?"
      ),
      reply: t(
        "BCA 0000 1234 56 atas nama Rani.",
        "BCA 0000 1234 56 under Rani."
      ),
      benefits: [
        t("Rapikan dengan tag", "Organize with tags"),
        t("Tanyakan lagi saat perlu", "Ask for details later"),
      ],
    },
  ]

  return (
    <section
      id="fitur-mobile"
      aria-labelledby="fitur-mobile-judul"
      className="scroll-mt-16 border-t border-border bg-secondary/20 md:hidden"
    >
      <div className="mx-auto max-w-xl px-5 py-10">
        <p className="text-label font-semibold text-primary-text">
          {t("Kenalan dengan fiturnya", "Explore the features")}
        </p>
        <h2
          id="fitur-mobile-judul"
          className="mt-2 font-heading text-[1.875rem] leading-[1.15] font-bold text-foreground"
        >
          {t("Satu chat, banyak yang beres.", "One chat, more things done.")}
        </h2>
        <p className="mt-3 text-body text-muted-foreground">
          {t(
            "Pilih fitur yang ingin kamu lihat. Buka satu per satu, sesuai kebutuhanmu.",
            "Choose what you want to explore, one feature at a time."
          )}
        </p>

        <div className="mt-7 divide-y divide-border border-y border-border">
          {features.map((feature, index) => {
            const Icon = feature.icon
            return (
              <details
                key={feature.title}
                name="landing-mobile-feature"
                className="group"
                open={index === 0}
              >
                <summary className="flex min-h-20 cursor-pointer list-none items-center gap-3 py-4 [&::-webkit-details-marker]:hidden">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary-text">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-foreground">
                      {feature.title}
                    </span>
                    <span className="mt-0.5 block text-sm leading-5 text-muted-foreground">
                      {feature.summary}
                    </span>
                  </span>
                  <ChevronDownIcon
                    className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </summary>
                <div className="pb-6">
                  <p className="pl-[3.25rem] text-sm leading-6 text-muted-foreground">
                    {feature.detail}
                  </p>
                  <div className="mt-4 rounded-2xl border border-border bg-card p-3.5">
                    <p className="text-xs font-semibold text-primary-text">
                      {t("Contoh chat", "Example chat")}
                    </p>
                    <p className="mt-3 ml-auto w-fit max-w-[95%] rounded-xl rounded-br-sm bg-primary px-3 py-2 text-sm leading-5 text-background">
                      <span className="sr-only">{t("Kamu: ", "You: ")}</span>
                      {feature.message}
                    </p>
                    <div className="mt-2 w-fit max-w-[95%] rounded-xl rounded-bl-sm bg-secondary px-3 py-2 text-sm leading-5 text-secondary-foreground">
                      <span className="sr-only">Satsy: </span>
                      {feature.reply}
                      {feature.replyAttachment ? (
                        <span className="mt-2 flex items-center gap-2 rounded-lg border border-border bg-card px-2 py-2 text-xs text-foreground">
                          <FileTextIcon
                            className="size-4 shrink-0 text-primary-text"
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {feature.replyAttachment}
                          </span>
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <ul className="mt-4 grid gap-2 pl-1 text-sm text-foreground">
                    {feature.benefits.map((benefit) => (
                      <li key={benefit} className="flex items-start gap-2">
                        <CheckIcon
                          className="mt-0.5 size-4 shrink-0 text-primary-text"
                          aria-hidden="true"
                        />
                        <span>{benefit}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </details>
            )
          })}
        </div>
      </div>
    </section>
  )
}
