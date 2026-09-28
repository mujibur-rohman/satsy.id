import {
  FileImageIcon,
  FileTextIcon,
  FolderIcon,
  HardDriveIcon,
  SearchIcon,
} from "lucide-react"
import { LandingChatExample } from "@/components/landing/landing-chat-example"
import { LandingDashboardFrame } from "@/components/landing/landing-dashboard-frame"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingFileManagerPreview({
  locale,
}: {
  locale: SupportedLocale
}) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const files = [
    {
      name: t("Proposal Brand Kopi.pdf", "Coffee Brand Proposal.pdf"),
      type: t("Dokumen · Proyek Klien", "Document · Client Projects"),
      size: "2,4 MB",
      icon: FileTextIcon,
      fresh: true,
    },
    {
      name: t("Foto Produk.jpg", "Product Photo.jpg"),
      type: t("Gambar · Konten", "Image · Content"),
      size: "1,8 MB",
      icon: FileImageIcon,
    },
    {
      name: t("Kontrak Kerja.pdf", "Work Contract.pdf"),
      type: t("Dokumen · Proyek Klien", "Document · Client Projects"),
      size: "860 KB",
      icon: FileTextIcon,
    },
  ]
  return (
    <div className="min-w-0">
      <LandingChatExample
        locale={locale}
        message={t(
          "Simpan file ini di folder Proyek Klien",
          "Save this file in Client Projects"
        )}
        attachment={t("Proposal Brand Kopi.pdf", "Coffee Brand Proposal.pdf")}
        reply={t(
          "Proposal Brand Kopi.pdf sudah kusimpan di Proyek Klien.",
          "Coffee Brand Proposal.pdf is saved in Client Projects."
        )}
        outcome={t(
          "File tersimpan dan bisa dicari lagi",
          "File is saved and easy to find again"
        )}
        followUp={{
          label: t("Saat butuh file lagi", "When you need the file again"),
          message: t(
            "Cari proposal brand kopi yang kemarin aku simpan",
            "Find the coffee brand proposal I saved yesterday"
          ),
          reply: t(
            "Ketemu: Proposal Brand Kopi.pdf di folder Proyek Klien. Ini filenya.",
            "Found it: Coffee Brand Proposal.pdf in Client Projects. Here's the file."
          ),
        }}
      />
      <LandingDashboardFrame locale={locale} feature="files">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-h3 text-foreground">
              {t("Manajemen file", "File management")}
            </h3>
            <p className="mt-1 text-caption text-muted-foreground">
              {t("Semua file / Proyek Klien", "All files / Client Projects")}
            </p>
          </div>
          <span className="flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-caption text-muted-foreground">
            <SearchIcon className="size-3.5" aria-hidden="true" />
            {t("Cari file…", "Search files…")}
          </span>
        </div>
        <p className="mt-6 mb-3 text-caption font-semibold text-muted-foreground">
          {t("Folder", "Folders")}
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          {[
            t("Proyek Klien", "Client Projects"),
            t("Konten", "Content"),
            t("Pribadi", "Personal"),
          ].map((name, index) => (
            <div
              key={name}
              className={`flex items-center gap-2 rounded-lg border px-3 py-3 text-caption ${index === 0 ? "border-primary bg-secondary/30 text-foreground" : "border-border text-muted-foreground"}`}
            >
              <FolderIcon
                className="size-4 shrink-0 text-primary-text"
                aria-hidden="true"
              />
              <span className="truncate">{name}</span>
            </div>
          ))}
        </div>
        <div className="mt-6 flex items-center justify-between gap-2 border-b border-border pb-2">
          <p className="text-caption font-semibold text-muted-foreground">
            {t("File terbaru", "Recent files")}
          </p>
          <p className="text-caption text-muted-foreground">
            3 {t("file", "files")}
          </p>
        </div>
        <div className="divide-y divide-border">
          {files.map(({ name, type, size, icon: Icon, fresh }) => (
            <div key={name} className="flex items-center gap-3 py-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary-text">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-label text-foreground">{name}</p>
                <p className="truncate text-caption text-muted-foreground">
                  {type}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <span
                  className="text-caption text-muted-foreground"
                  data-numeric
                >
                  {size}
                </span>
                {fresh && (
                  <p className="text-caption text-success-text">
                    {t("Ditemukan lewat chat", "Found in chat")}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 flex items-center gap-2 text-caption text-muted-foreground">
          <HardDriveIcon className="size-4" aria-hidden="true" />
          {t("Penyimpanan: 1,2 GB dari 5 GB", "Storage: 1.2 GB of 5 GB")}
        </p>
      </LandingDashboardFrame>
    </div>
  )
}
