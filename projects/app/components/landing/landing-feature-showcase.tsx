"use client"

import { useState } from "react"
import {
  BellRingIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronRightIcon,
  FileTextIcon,
  FolderOpenIcon,
  ListTodoIcon,
  NotebookPenIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react"

import { translate, type SupportedLocale } from "@/lib/i18n"

export type FeatureKey =
  "reminders" | "finance" | "events" | "tasks" | "files" | "notes"

type Feature = {
  key: FeatureKey
  icon: LucideIcon
  name: string
  title: string
  description: string
  message: string
  reply: string
  points: [string, string]
}

export function LandingFeatureShowcase({
  locale,
}: {
  locale: SupportedLocale
}) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const [selected, setSelected] = useState(0)
  const features: Feature[] = [
    {
      key: "reminders",
      icon: BellRingIcon,
      name: t("Pengingat", "Reminders"),
      title: t("Yang penting nggak kelewat.", "Never miss what matters."),
      description: t(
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
      points: [
        t("Pengingat lewat chat", "Reminders in chat"),
        t("Bisa berulang atau ditunda", "Repeat or reschedule"),
      ],
    },
    {
      key: "finance",
      icon: WalletIcon,
      name: t("Keuangan", "Finances"),
      title: t(
        "Uang tercatat tanpa ribet.",
        "Track money without the busywork."
      ),
      description: t(
        "Catat uang masuk dan keluar lewat chat. Lihat kategori, anggaran, dan laporan yang membantu kamu memahami pola belanja.",
        "Record income and expenses in chat. See categories, budgets, and reports that reveal your spending patterns."
      ),
      message: t(
        "Catat makan siang 35 ribu, bayar pakai GoPay",
        "Record lunch for Rp35,000, paid with GoPay"
      ),
      reply: t(
        "Tercatat: makan siang Rp35.000 · Makanan · GoPay.",
        "Recorded: lunch Rp35,000 · Food · GoPay."
      ),
      points: [
        t("Kategori otomatis", "Automatic categories"),
        t("Anggaran dan laporan", "Budgets and reports"),
      ],
    },
    {
      key: "events",
      icon: CalendarDaysIcon,
      name: t("Acara", "Events"),
      title: t("Dari chat, langsung jadi agenda.", "From chat to calendar."),
      description: t(
        "Buat dan ubah acara lewat percakapan. Lihat jadwal harian dan hubungkan Google Calendar agar agenda tetap sinkron.",
        "Create and change events in conversation. See your daily schedule and sync it with Google Calendar."
      ),
      message: t(
        "Jadwalkan meeting klien Kamis jam 3 sore, satu jam",
        "Schedule a client meeting Thursday at 3 PM for an hour"
      ),
      reply: t(
        "Oke, meeting klien masuk agenda Kamis pukul 15.00.",
        "Done. Client meeting is on Thursday at 3 PM."
      ),
      points: [
        t("Cek agenda lewat chat", "Check plans in chat"),
        t("Sinkron Google Calendar", "Google Calendar sync"),
      ],
    },
    {
      key: "tasks",
      icon: ListTodoIcon,
      name: t("Tugas", "Tasks"),
      title: t("Kerjaan tersusun, kepala lebih lega.", "Keep work in order."),
      description: t(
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
      points: [
        t("Papan tugas", "Task board"),
        t("Prioritas dan tenggat", "Priorities and deadlines"),
      ],
    },
    {
      key: "files",
      icon: FolderOpenIcon,
      name: t("File & foto", "Files & photos"),
      title: t(
        "Simpan sekali. Minta lagi saat perlu.",
        "Save it once. Ask for it later."
      ),
      description: t(
        "Kirim dokumen atau foto ke Satsy. Simpan dalam folder, lalu minta kembali tanpa menggulir riwayat chat.",
        "Send Satsy a document or photo. Keep it in a folder and ask for it again without scrolling through old chats."
      ),
      message: t(
        "Tolong cari proposal brand kopi yang kemarin kusimpan",
        "Find the coffee brand proposal I saved yesterday"
      ),
      reply: t(
        "Ketemu: Proposal Brand Kopi.pdf di folder Proyek Klien. Ini filenya.",
        "Found: Coffee Brand Proposal.pdf in Client Projects. Here’s the file."
      ),
      points: [
        t("Folder untuk merapikan", "Folders to stay organized"),
        t("Cari dengan konteks", "Search with context"),
      ],
    },
    {
      key: "notes",
      icon: NotebookPenIcon,
      name: t("Catatan", "Notes"),
      title: t(
        "Detail penting selalu dekat.",
        "Important details within reach."
      ),
      description: t(
        "Titip nomor rekening, alamat, atau informasi lain. Beri tag, lalu tanyakan kembali dengan bahasa sehari-hari.",
        "Keep account numbers, addresses, and other details. Add tags, then ask for them in your own words."
      ),
      message: t(
        "Nomor rekening BCA proyek yang kusimpan berapa?",
        "What BCA account number did I save for the project?"
      ),
      reply: t(
        "BCA 0000 1234 56 atas nama Rani.",
        "BCA 0000 1234 56 under Rani."
      ),
      points: [
        t("Catatan dengan tag", "Notes with tags"),
        t("Cari berdasarkan isi", "Search by content"),
      ],
    },
  ]
  const feature = features[selected]
  const Icon = feature.icon

  return (
    <section
      id="fitur"
      aria-labelledby="fitur-judul"
      className="hidden scroll-mt-20 border-t border-border bg-secondary/15 md:block"
    >
      <div className="mx-auto max-w-5xl px-6 py-16 lg:py-20">
        <div className="mb-9 max-w-2xl">
          <p className="text-label font-semibold text-primary-text">
            {t("Kenali Satsy", "Meet Satsy")}
          </p>
          <h2
            id="fitur-judul"
            className="mt-2 font-heading text-[2.5rem] leading-[1.15] font-bold tracking-tight text-foreground lg:text-[3rem]"
          >
            {t(
              "Satu chat untuk banyak hal.",
              "One chat for the things that matter."
            )}
          </h2>
          <p className="mt-3 text-body-lg text-muted-foreground">
            {t(
              "Pilih fitur untuk melihat bagaimana pesanmu jadi sesuatu yang benar-benar beres.",
              "Choose a feature to see how a simple message turns into something done."
            )}
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:items-start">
          <nav
            aria-label={t("Pilih fitur", "Choose a feature")}
            className="grid grid-cols-3 gap-2 lg:grid-cols-1"
          >
            {features.map(({ key, icon: ItemIcon, name }, index) => (
              <button
                key={key}
                type="button"
                aria-pressed={selected === index}
                aria-controls="fitur-panel"
                onClick={() => setSelected(index)}
                className={`flex min-h-14 items-center justify-center gap-2 rounded-xl border px-3 py-3 text-center text-sm font-semibold transition-colors lg:justify-start lg:text-left ${selected === index ? "border-primary bg-card text-foreground shadow-card" : "border-transparent text-muted-foreground hover:border-border hover:bg-card/70 hover:text-foreground"}`}
              >
                <ItemIcon
                  className={`size-4 shrink-0 ${selected === index ? "text-primary-text" : ""}`}
                  aria-hidden="true"
                />
                <span>{name}</span>
                <ChevronRightIcon
                  className="ml-auto hidden size-4 text-primary-text lg:block"
                  aria-hidden="true"
                />
              </button>
            ))}
          </nav>

          <div
            id="fitur-panel"
            aria-live="polite"
            className="min-w-0 overflow-hidden rounded-[1.75rem] border border-border bg-card shadow-card"
          >
            <div className="grid gap-8 p-6 md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] md:gap-6 md:p-8 xl:gap-10 xl:p-10">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-label font-semibold text-primary-text">
                  <Icon className="size-4" aria-hidden="true" />
                  <span data-numeric>
                    {String(selected + 1).padStart(2, "0")} / 06
                  </span>
                  <span>· {feature.name}</span>
                </div>
                <h3 className="mt-4 font-heading text-[2rem] leading-[1.12] font-bold text-balance text-foreground">
                  {feature.title}
                </h3>
                <p className="mt-4 text-body text-pretty text-muted-foreground">
                  {feature.description}
                </p>
                <ul className="mt-5 flex flex-wrap gap-2">
                  {feature.points.map((point) => (
                    <li
                      key={point}
                      className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-xs font-medium text-foreground"
                    >
                      <CheckIcon
                        className="size-3.5 text-primary-text"
                        aria-hidden="true"
                      />
                      {point}
                    </li>
                  ))}
                </ul>
                <div className="mt-8">
                  <p className="mb-3 text-xs font-semibold text-muted-foreground">
                    {t("Contoh percakapan", "Example conversation")}
                  </p>
                  <div className="flex flex-col gap-2 rounded-2xl border border-border bg-background p-4">
                    <p className="ml-auto w-fit max-w-[92%] rounded-xl rounded-br-sm bg-primary px-3 py-2 text-sm leading-6 text-background">
                      <span className="sr-only">{t("Kamu: ", "You: ")}</span>
                      {feature.message}
                    </p>
                    <div className="w-fit max-w-[92%] rounded-xl rounded-bl-sm bg-secondary px-3 py-2 text-sm leading-6 text-secondary-foreground">
                      <span className="sr-only">Satsy: </span>
                      {feature.reply}
                      {feature.key === "files" ? (
                        <span className="mt-2 flex items-center gap-2 rounded-lg border border-border bg-card px-2 py-1.5 text-xs text-foreground">
                          <FileTextIcon
                            className="size-4 shrink-0 text-primary-text"
                            aria-hidden="true"
                          />
                          {t(
                            "Proposal Brand Kopi.pdf",
                            "Coffee Brand Proposal.pdf"
                          )}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
              <LandingFeaturePreview
                key={feature.key}
                kind={feature.key}
                locale={locale}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export function LandingFeaturePreview({
  kind,
  locale,
  showFrameHeader = true,
}: {
  kind: FeatureKey
  locale: SupportedLocale
  showFrameHeader?: boolean
}) {
  const t = (id: string, en: string) => translate(locale, id, en)
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-background">
      {showFrameHeader ? (
        <div className="flex items-center justify-between gap-3 border-b border-border bg-secondary/20 px-4 py-3">
          <span className="font-heading text-base font-bold text-foreground">
            Satsy
          </span>
          <span className="text-xs text-muted-foreground">
            {t("Cuplikan dashboard", "Dashboard preview")}
          </span>
        </div>
      ) : null}
      <div className="flex flex-1 flex-col justify-center p-5 xl:p-6">
        {kind === "reminders" ? <ReminderPreview locale={locale} /> : null}
        {kind === "finance" ? <FinancePreview locale={locale} /> : null}
        {kind === "events" ? <EventPreview locale={locale} /> : null}
        {kind === "tasks" ? <TaskPreview locale={locale} /> : null}
        {kind === "files" ? <FilePreview locale={locale} /> : null}
        {kind === "notes" ? <NotePreview locale={locale} /> : null}
      </div>
    </div>
  )
}

function ReminderPreview({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground">
        {t("PENGINGAT BERIKUTNYA", "UPCOMING REMINDERS")}
      </p>
      <div className="mt-4 rounded-xl border border-primary bg-secondary/25 p-4">
        <div className="flex items-center gap-3">
          <BellRingIcon
            className="size-5 text-primary-text"
            aria-hidden="true"
          />
          <strong className="text-foreground">
            {t("Bayar internet", "Pay internet bill")}
          </strong>
        </div>
        <p className="mt-3 text-2xl font-bold text-foreground" data-numeric>
          09.00
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {t(
            "Setiap tanggal 5 · Berulang bulanan",
            "Every 5th · Repeats monthly"
          )}
        </p>
      </div>
      <div className="mt-3 flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-sm">
        <span>{t("Follow-up proposal", "Follow up on proposal")}</span>
        <span className="text-muted-foreground">{t("Besok", "Tomorrow")}</span>
      </div>
    </div>
  )
}

function FinancePreview({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground">
        {t("KEUANGAN BULAN INI", "THIS MONTH’S FINANCES")}
      </p>
      <div className="mt-4 rounded-xl border border-border bg-card p-4">
        <p className="text-sm text-muted-foreground">
          {t("Pengeluaran tercatat", "Recorded expenses")}
        </p>
        <strong
          className="mt-1 block font-heading text-3xl text-foreground"
          data-numeric
        >
          Rp3.250.000
        </strong>
        <div className="mt-5 flex justify-between text-xs text-muted-foreground">
          <span>{t("Anggaran Rp4.000.000", "Budget Rp4,000,000")}</span>
          <span>81%</span>
        </div>
        <div className="mt-2 h-2 rounded-full bg-secondary" aria-hidden="true">
          <div className="h-full w-[81%] rounded-full bg-primary" />
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm">
        <span>{t("Makan siang · GoPay", "Lunch · GoPay")}</span>
        <strong className="whitespace-nowrap text-primary-text" data-numeric>
          −Rp35.000
        </strong>
      </div>
    </div>
  )
}

function EventPreview({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const days = t(
    "Sen,Sel,Rab,Kam,Jum,Sab,Min",
    "Mon,Tue,Wed,Thu,Fri,Sat,Sun"
  ).split(",")
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground">
        {t("AGENDA HARI KAMIS", "THURSDAY’S AGENDA")}
      </p>
      <div className="mt-4 grid grid-cols-7 gap-1">
        {days.map((day, index) => (
          <span
            key={day}
            className={`rounded-lg py-2 text-center text-xs ${index === 3 ? "bg-primary font-semibold text-background" : "bg-card text-muted-foreground"}`}
          >
            {day}
          </span>
        ))}
      </div>
      <div className="mt-5 border-l-2 border-primary pl-4">
        <p className="text-xs text-muted-foreground" data-numeric>
          15.00–16.00
        </p>
        <strong className="mt-1 block text-foreground">
          {t("Meeting klien", "Client meeting")}
        </strong>
        <p className="mt-1 text-xs text-success-text">
          {t("Tersinkron ke Google Calendar", "Synced to Google Calendar")}
        </p>
      </div>
      <div className="mt-5 border-l-2 border-border pl-4">
        <p className="text-xs text-muted-foreground" data-numeric>
          16.30
        </p>
        <span className="text-sm text-foreground">
          {t("Waktu fokus", "Focus time")}
        </span>
      </div>
    </div>
  )
}

function TaskPreview({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground">
        {t("PAPAN TUGAS", "TASK BOARD")}
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        <div className="rounded-xl bg-secondary/45 p-3">
          <p className="mb-3 text-xs font-semibold text-muted-foreground">
            {t("Perlu dikerjakan", "To do")}
          </p>
          <div className="rounded-lg border border-primary bg-card p-3">
            <strong className="text-sm text-foreground">
              {t("Review proposal", "Review proposal")}
            </strong>
            <p className="mt-2 text-xs text-primary-text">
              {t("Tenggat besok", "Due tomorrow")}
            </p>
          </div>
        </div>
        <div className="rounded-xl bg-secondary/20 p-3">
          <p className="mb-3 text-xs font-semibold text-muted-foreground">
            {t("Selesai", "Done")}
          </p>
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-3 text-sm">
            <CheckIcon
              className="size-4 text-success-text"
              aria-hidden="true"
            />
            {t("Kirim brief", "Send brief")}
          </div>
        </div>
      </div>
    </div>
  )
}

function FilePreview({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground">
        {t("FILE / PROYEK KLIEN", "FILES / CLIENT PROJECTS")}
      </p>
      <div className="mt-4 flex items-center gap-3 rounded-xl border border-primary bg-secondary/25 px-4 py-4">
        <FolderOpenIcon
          className="size-5 text-primary-text"
          aria-hidden="true"
        />
        <span className="font-semibold text-foreground">
          {t("Proyek Klien", "Client Projects")}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-4">
        <FileTextIcon
          className="size-5 shrink-0 text-primary-text"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {t("Proposal Brand Kopi.pdf", "Coffee Brand Proposal.pdf")}
          </p>
          <p className="text-xs text-muted-foreground">PDF · 2,4 MB</p>
        </div>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        {t(
          "Bisa diminta lagi lewat chat kapan pun.",
          "Ask for it again in chat anytime."
        )}
      </p>
    </div>
  )
}

function NotePreview({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground">
        {t("CATATAN TERSIMPAN", "SAVED NOTE")}
      </p>
      <div className="mt-4 rounded-xl border border-primary bg-card p-5">
        <div className="flex items-center gap-2">
          <NotebookPenIcon
            className="size-5 text-primary-text"
            aria-hidden="true"
          />
          <strong className="text-foreground">
            {t("Rekening BCA proyek", "Project BCA account")}
          </strong>
        </div>
        <p className="mt-5 text-sm text-muted-foreground" data-numeric>
          BCA · 0000 1234 56 · Rani
        </p>
        <span className="mt-4 inline-flex rounded-full bg-secondary px-3 py-1 text-xs text-primary-text">
          {t("#pembayaran", "#payments")}
        </span>
      </div>
    </div>
  )
}
