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

import {
  LandingFeaturePreview,
  type FeatureKey,
} from "@/components/landing/landing-feature-showcase"
import { translate, type SupportedLocale } from "@/lib/i18n"

type Feature = {
  key: FeatureKey
  icon: LucideIcon
  title: string
  summary: string
  heading: string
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
      key: "reminders",
      icon: BellRingIcon,
      title: t("Pengingat", "Reminders"),
      summary: t(
        "Titip jadwal, diingatkan lewat chat.",
        "Set a time, get a reminder in chat."
      ),
      heading: t("Yang penting nggak kelewat.", "Never miss what matters."),
      detail: t(
        "Titip tagihan, rutinitas, atau janji lewat chat. Satsy mengingatkan tepat waktu, sekali atau berulang.",
        "Hand off bills, routines, or appointments in chat. Satsy reminds you on time, once or regularly."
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
        t("Pengingat lewat chat", "Reminders in chat"),
        t("Bisa berulang atau ditunda", "Repeat or reschedule"),
      ],
    },
    {
      key: "finance",
      icon: WalletIcon,
      title: t("Keuangan", "Finances"),
      summary: t(
        "Catat pengeluaran dan lihat laporannya.",
        "Track spending and see your report."
      ),
      heading: t(
        "Uang tercatat tanpa ribet.",
        "Track money without the busywork."
      ),
      detail: t(
        "Catat uang masuk dan keluar lewat chat. Lihat kategori, anggaran, dan laporan yang membantu kamu memahami pola belanja.",
        "Record income and expenses in chat. See categories, budgets, and reports that reveal your spending patterns."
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
        t("Kategori otomatis", "Automatic categories"),
        t("Anggaran dan laporan", "Budgets and reports"),
      ],
    },
    {
      key: "events",
      icon: CalendarDaysIcon,
      title: t("Acara & kalender", "Events & calendar"),
      summary: t(
        "Buat agenda dari satu pesan.",
        "Create an event from one message."
      ),
      heading: t("Dari chat, langsung jadi agenda.", "From chat to calendar."),
      detail: t(
        "Buat dan ubah acara lewat percakapan. Lihat jadwal harian dan hubungkan Google Calendar agar agenda tetap sinkron.",
        "Create and change events in conversation. See your daily schedule and sync it with Google Calendar."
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
        t("Cek agenda lewat chat", "Check plans in chat"),
        t("Sinkron Google Calendar", "Google Calendar sync"),
      ],
    },
    {
      key: "tasks",
      icon: ListTodoIcon,
      title: t("Tugas", "Tasks"),
      summary: t(
        "Ubah obrolan jadi daftar tugas.",
        "Turn a chat into a task list."
      ),
      heading: t("Kerjaan tersusun, kepala lebih lega.", "Keep work in order."),
      detail: t(
        "Ubah pesan jadi tugas, beri tenggat, lalu pantau progresnya di papan tugas. Kamu juga bisa menambah tugas dari dashboard.",
        "Turn messages into tasks, add deadlines, and track progress on the task board. Add tasks from the dashboard too."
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
        t("Papan tugas", "Task board"),
        t("Prioritas dan tenggat", "Priorities and deadlines"),
      ],
    },
    {
      key: "files",
      icon: FolderOpenIcon,
      title: t("File & foto", "Files & photos"),
      summary: t(
        "Simpan sekali, minta lagi saat perlu.",
        "Save it once, ask for it later."
      ),
      heading: t(
        "Simpan sekali. Minta lagi saat perlu.",
        "Save it once. Ask for it later."
      ),
      detail: t(
        "Kirim dokumen atau foto ke Satsy. Simpan dalam folder, lalu minta kembali tanpa menggulir riwayat chat.",
        "Send Satsy a document or photo. Keep it in a folder and ask for it again without scrolling through old chats."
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
        t("Folder untuk merapikan", "Folders to stay organized"),
        t("Cari dengan konteks", "Search with context"),
      ],
    },
    {
      key: "notes",
      icon: NotebookPenIcon,
      title: t("Catatan", "Notes"),
      summary: t(
        "Detail penting mudah ditemukan lagi.",
        "Find important details again easily."
      ),
      heading: t(
        "Detail penting selalu dekat.",
        "Important details within reach."
      ),
      detail: t(
        "Titip nomor rekening, alamat, atau informasi lain. Beri tag, lalu tanyakan kembali dengan bahasa sehari-hari.",
        "Keep account numbers, addresses, and other details. Add tags, then ask for them in your own words."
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
        t("Catatan dengan tag", "Notes with tags"),
        t("Cari berdasarkan isi", "Search by content"),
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

        <div className="mt-7 space-y-2">
          {features.map((feature, index) => {
            const Icon = feature.icon
            return (
              <details
                key={feature.title}
                name="landing-mobile-feature"
                className="group overflow-hidden rounded-2xl border border-border bg-background transition-colors open:border-primary/50 open:bg-secondary/60 open:shadow-card"
                open={index === 0}
              >
                <summary className="flex min-h-20 cursor-pointer list-none items-center gap-3 px-4 py-4 group-open:border-b group-open:border-border/70 [&::-webkit-details-marker]:hidden">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary-text group-open:bg-primary group-open:text-primary-foreground">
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
                <div className="px-4 pt-5 pb-6">
                  <h3 className="font-heading text-[1.5rem] leading-[1.15] font-bold text-balance text-foreground">
                    {feature.heading}
                  </h3>
                  <p className="mt-3 text-body text-pretty text-muted-foreground">
                    {feature.detail}
                  </p>
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {feature.benefits.map((benefit) => (
                      <li
                        key={benefit}
                        className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-xs font-medium text-foreground"
                      >
                        <CheckIcon
                          className="size-3.5 shrink-0 text-primary-text"
                          aria-hidden="true"
                        />
                        {benefit}
                      </li>
                    ))}
                  </ul>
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
                  <div className="mt-4">
                    <LandingFeaturePreview
                      kind={feature.key}
                      locale={locale}
                      showFrameHeader={false}
                    />
                  </div>
                </div>
              </details>
            )
          })}
        </div>
      </div>
    </section>
  )
}
