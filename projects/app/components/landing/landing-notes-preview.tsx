import { NotebookPenIcon, SearchIcon } from "lucide-react"
import { LandingChatExample } from "@/components/landing/landing-chat-example"
import { LandingDashboardFrame } from "@/components/landing/landing-dashboard-frame"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingNotesPreview({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  return (
    <div className="min-w-0">
      <LandingChatExample
        locale={locale}
        message={t(
          "Simpan nomor rekening BCA untuk pembayaran proyek: 0000 1234 56 atas nama Rani. Tag pembayaran ya.",
          "Save this BCA account for project payments: 0000 1234 56 under Rani. Tag it payments."
        )}
        reply={t(
          "Sudah kusimpan sebagai catatan Rekening BCA proyek, dengan tag #pembayaran.",
          "Saved as Project BCA account with the #payments tag."
        )}
        outcome={t("Catatan siap dicari lagi", "Note is ready to find later")}
        followUp={{
          label: t(
            "Saat butuh detailnya lagi",
            "When you need the detail again"
          ),
          message: t(
            "Nomor rekening BCA untuk pembayaran proyek berapa?",
            "What's the BCA account number for project payments?"
          ),
          reply: t(
            "BCA 0000 1234 56 atas nama Rani.",
            "BCA 0000 1234 56 under Rani."
          ),
        }}
      />
      <LandingDashboardFrame locale={locale} feature="notes">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-h3 text-foreground">{t("Catatan", "Notes")}</h3>
            <p className="mt-1 text-caption text-muted-foreground">
              {t("Detail penting yang tersimpan", "Saved important details")}
            </p>
          </div>
          <span className="rounded-full bg-secondary px-3 py-1 text-caption text-foreground">
            3 {t("catatan", "notes")}
          </span>
        </div>
        <div className="mt-5 flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-caption text-muted-foreground">
          <SearchIcon className="size-4" aria-hidden="true" />
          {t(
            "Cari judul, isi, atau label…",
            "Search titles, content, or labels…"
          )}
        </div>
        <div className="mt-3 flex gap-2 text-caption">
          <span className="rounded-full bg-secondary px-3 py-1 text-foreground">
            {t("Semua", "All")}
          </span>
          <span className="rounded-full border border-border px-3 py-1 text-muted-foreground">
            {t("#pembayaran", "#payments")}
          </span>
          <span className="rounded-full border border-border px-3 py-1 text-muted-foreground">
            {t("#kerja", "#work")}
          </span>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <article className="rounded-xl border border-primary bg-secondary/15 p-4">
            <p className="mb-3 flex items-center gap-2 text-caption text-success-text">
              <NotebookPenIcon className="size-4" aria-hidden="true" />
              {t("Baru dari chat", "Just saved from chat")}
            </p>
            <h4 className="text-label text-foreground">
              {t("Rekening BCA proyek", "Project BCA account")}
            </h4>
            <p className="mt-2 text-caption text-muted-foreground">
              {t("BCA · 0000 1234 56 · a.n. Rani", "BCA · 0000 1234 56 · Rani")}
            </p>
            <p className="mt-4 text-caption text-primary-text">
              {t("#pembayaran", "#payments")}
            </p>
          </article>
          <article className="rounded-xl border border-border p-4">
            <p className="mb-3 flex items-center gap-2 text-caption text-muted-foreground">
              <NotebookPenIcon className="size-4" aria-hidden="true" />
              {t("Kemarin", "Yesterday")}
            </p>
            <h4 className="text-label text-foreground">
              {t("Poin rapat tim", "Team meeting notes")}
            </h4>
            <p className="mt-2 text-caption text-muted-foreground">
              {t(
                "Prioritas desain, konten, dan jadwal rilis minggu ini.",
                "Design priorities, content, and this week's release schedule."
              )}
            </p>
            <p className="mt-4 text-caption text-primary-text">
              {t("#kerja", "#work")}
            </p>
          </article>
        </div>
      </LandingDashboardFrame>
    </div>
  )
}
