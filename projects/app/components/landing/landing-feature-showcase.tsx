"use client"

import { UI_FEATURES } from "@/lib/ui-features"

import { useState } from "react"
import {
  ArrowUpRightIcon,
  BellRingIcon,
  CalendarDaysIcon,
  CheckCheckIcon,
  CheckSquareIcon,
  FolderIcon,
  NotebookPenIcon,
  WalletIcon,
} from "lucide-react"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { LandingReveal } from "@/components/landing/landing-reveal"
import { LandingWhatsappChat } from "@/components/landing/landing-whatsapp-chat"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingFeatureShowcase({
  locale,
}: {
  locale: SupportedLocale
}) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const [selected, setSelected] = useState("reminders")
  const features = [
    {
      id: "reminders",
      icon: BellRingIcon,
      label: t("Pengingat", "Reminders"),
      title: t(
        "Yang penting, nggak kelupaan.",
        "Keep the important things in mind."
      ),
      description: t(
        "Sekali atau berulang. Satsy colek pas waktunya.",
        "Once or on repeat. Satsy nudges you when it's time."
      ),
      message: t(
        "ingetin besok jam 9 bayar listrik",
        "remind me to pay the electricity bill tomorrow at 9 AM"
      ),
      reply: t(
        "⏰ Pengingat terpasang\n\nBayar listrik\n🗓️ Waktu: besok, 09.00\n\nKalau mau, aku bisa ingetin lebih awal.",
        "⏰ Reminder set\n\nPay electricity bill\n🗓️ Tomorrow, 9:00 AM\n\nI can remind you earlier if you'd like."
      ),
      outcome: t(
        "Pengingat tersimpan. Pikiran lebih tenang.",
        "Reminder saved. One less thing to remember."
      ),
    },
    {
      id: "finance",
      icon: WalletIcon,
      label: t("Keuangan", "Finances"),
      title: t("Uang ke mana? Ada catatannya.", "Know where your money goes."),
      description: t(
        "Catat pemasukan, pengeluaran, dan cek laporanmu.",
        "Track income, expenses, and check your reports."
      ),
      message: t("tadi ngopi 25 ribu", "spent 25 thousand on coffee"),
      reply: t(
        "💸 Pengeluaran tercatat\n\nKopi · Rp25.000\nKategori: Makanan & minuman",
        "💸 Expense recorded\n\nCoffee · Rp25,000\nCategory: Food & drinks"
      ),
      outcome: t(
        "Masuk laporan keuangan. Tanpa isi formulir.",
        "Added to your finances. No forms to fill out."
      ),
    },
    {
      id: "events",
      icon: CalendarDaysIcon,
      label: t("Acara", "Events"),
      title: t(
        "Jadwal rapi, hari lebih santai.",
        "A little order for your calendar."
      ),
      description: t(
        UI_FEATURES.googleCalendar
          ? "Atur acara dan sinkronkan dengan Google Calendar."
          : "Atur acara dan pantau agenda lewat chat atau dashboard.",
        UI_FEATURES.googleCalendar
          ? "Plan events and sync them with Google Calendar."
          : "Plan events and review your agenda in chat or the dashboard."
      ),
      message: t(
        "besok jam 3 sampai 4 meeting sama vendor",
        "meeting with the vendor tomorrow from 3 to 4 PM"
      ),
      reply: t(
        "Meeting vendor udah aku masukin sebagai acara besok jam 3–4 sore. Tapi bentrok sama Rapat tim sampai 15.30; tetap jalan atau aku geser?",
        "I've added the vendor meeting for tomorrow, 3–4 PM. It overlaps with the team meeting until 3:30 PM. Keep it or move it?"
      ),
      outcome: t(
        "Acara tercatat. Jadwal bentrok ikut ketahuan.",
        "Event saved. Scheduling conflicts spotted."
      ),
    },
    {
      id: "tasks",
      icon: CheckSquareIcon,
      label: t("Tugas", "Tasks"),
      title: t("Satu-satu, jadi beres.", "One thing at a time. Done."),
      description: t(
        "Tambah tugas, pasang tenggat, cek yang belum kelar.",
        "Add tasks, set deadlines, and see what's left."
      ),
      message: t(
        "tugas apa aja yang belum kelar",
        "what tasks are still unfinished"
      ),
      reply: t(
        "📌 Masih ada 3 tugas\n\n1. Revisi proposal klien A · Jumat 17.00\n2. Bayar BPJS · Sabtu 09.00\n3. Balas email Pak Rudi · tanpa tenggat",
        "📌 3 tasks left\n\n1. Revise client A's proposal · Friday 5 PM\n2. Pay BPJS · Saturday 9 AM\n3. Reply to Rudi's email · no deadline"
      ),
      outcome: t(
        "Semua tugas kelihatan, termasuk tenggatnya.",
        "All your tasks and deadlines, in one place."
      ),
    },
    {
      id: "files",
      icon: FolderIcon,
      label: t("File & foto", "Files & photos"),
      title: t("Titip sekarang, ketemu nanti.", "Save it now. Find it later."),
      description: t(
        "Simpan file dan foto. Cari lagi cukup sebut konteksnya.",
        "Save files and photos. Find them again by context."
      ),
      message: t(
        "cariin proposal yang aku kirim kemarin",
        "find the proposal I sent yesterday"
      ),
      reply: t(
        "📎 Ketemu, ini proposal yang kamu simpan kemarin.\n\n📄 Proposal kerja sama.pdf\n\nAku kirim lagi filenya di chat ini.",
        "📎 Found the proposal you saved yesterday.\n\n📄 Partnership proposal.pdf\n\nI'll send the file here again."
      ),
      outcome: t(
        "File asli dikirim kembali ke percakapanmu.",
        "The original file, sent right back to your chat."
      ),
    },
    {
      id: "notes",
      icon: NotebookPenIcon,
      label: t("Catatan", "Notes"),
      title: t("Ide lewat? Tangkap dulu.", "Catch that thought."),
      description: t(
        "Simpan ide spontan, temukan lagi saat dibutuhkan.",
        "Save passing thoughts. Find them when you need them."
      ),
      message: t(
        "catat ide konten: tips nabung buat freelancer",
        "save a content idea: saving tips for freelancers"
      ),
      reply: t(
        "📝 Catatan tersimpan\n\nIde konten: tips nabung buat freelancer\n\nUdah aku pegang. Nanti tinggal bilang kalau mau dicari lagi.",
        "📝 Note saved\n\nContent idea: saving tips for freelancers\n\nJust ask when you want to find it again."
      ),
      outcome: t(
        "Ide aman tersimpan, bukan tenggelam di chat.",
        "Idea saved. No more losing it in your chats."
      ),
    },
  ]
  const feature = features.find((item) => item.id === selected) ?? features[0]
  function selectFeature(values: unknown) {
    const next = Array.isArray(values) ? values[0] : values
    if (typeof next === "string" && features.some((item) => item.id === next))
      setSelected(next)
  }
  return (
    <section
      id="fitur"
      aria-labelledby="fitur-title"
      className="landing-section landing-feature-section"
    >
      <LandingReveal className="landing-container">
        <div className="landing-feature-heading">
          <h2 id="fitur-title" className="landing-section-title">
            {t(
              "Satu chat untuk banyak hal.",
              "One chat. So many possibilities."
            )}
          </h2>
          <p className="landing-section-intro">
            {t(
              "Coba pilih urusanmu. Begini Satsy bantuin.",
              "Pick something to do. Here's how Satsy helps."
            )}
          </p>
        </div>
        <nav aria-label={t("Pilih fitur", "Choose a feature")}>
          <ToggleGroup
            value={[selected]}
            onValueChange={selectFeature}
            className="landing-feature-options"
            aria-label={t("Fitur Satsy", "Satsy features")}
          >
            {features.map(({ id, icon: Icon, label }) => (
              <ToggleGroupItem
                key={id}
                value={id}
                aria-controls="landing-feature-panel"
              >
                <Icon data-icon="inline-start" aria-hidden="true" />
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </nav>
        <div
          id="landing-feature-panel"
          className="landing-feature-panel"
          role="region"
          aria-label={feature.label}
        >
          <div className="landing-feature-copy">
            <span className="landing-feature-icon">
              <feature.icon size={30} strokeWidth={1.5} aria-hidden="true" />
            </span>
            <h3>{feature.title}</h3>
            <p>{feature.description}</p>
            <a href="#cara-kerja" className="landing-text-link">
              {t("Lihat cara mulainya", "See how to get started")}
              <ArrowUpRightIcon size={17} aria-hidden="true" />
            </a>
          </div>
          <div className="landing-demo">
            <LandingWhatsappChat
              locale={locale}
              message={feature.message}
              reply={feature.reply}
              conversationKey={selected}
              feature={selected}
            />
            <p className="landing-whatsapp-caption">
              {t("Contoh percakapan WhatsApp", "WhatsApp conversation example")}
            </p>
          </div>
        </div>
        <p className="landing-feature-outcome">
          <CheckCheckIcon size={18} aria-hidden="true" />
          {feature.outcome}
        </p>
      </LandingReveal>
    </section>
  )
}
