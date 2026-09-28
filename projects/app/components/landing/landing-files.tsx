import { FolderOpenIcon, SearchIcon, ImageIcon } from "lucide-react"

import { PhonePreview } from "@/components/landing/phone-preview"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingFiles({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const benefits = [
    {
      icon: FolderOpenIcon,
      title: t("Rapi dalam folder", "Organized in folders"),
      body: t(
        "Kelompokkan dokumen dan kelola file dari dashboard.",
        "Group documents and manage your files from the dashboard."
      ),
    },
    {
      icon: SearchIcon,
      title: t("Cari pakai konteks", "Search with context"),
      body: t(
        "Minta proposal kemarin atau kontrak bulan lalu lewat chat.",
        "Ask for yesterday’s proposal or last month’s contract in chat."
      ),
    },
    {
      icon: ImageIcon,
      title: t("Foto juga bisa", "Photos, too"),
      body: t(
        "Simpan foto penting dan temukan lagi saat dibutuhkan.",
        "Save important photos and find them again when you need them."
      ),
    },
  ]

  return (
    <section
      id="file"
      aria-labelledby="file-judul"
      className="scroll-mt-24 border-t border-border bg-secondary/20"
    >
      <div className="mx-auto grid max-w-5xl grid-cols-1 items-center gap-12 px-6 py-16 md:grid-cols-[minmax(0,1fr)_18rem] md:gap-16">
        <div className="min-w-0">
          <p className="text-label text-primary-text">
            {t("05 / File & foto", "05 / Files & photos")}
          </p>
          <h2
            id="file-judul"
            className="mt-3 text-h1 text-balance text-foreground"
          >
            {t(
              "Simpan sekali. Temukan saat perlu.",
              "Save it once. Find it when you need it."
            )}
          </h2>
          <p className="mt-4 max-w-[48ch] text-body-lg text-pretty text-muted-foreground">
            {t(
              "Kirim file dan foto ke Satsy, lalu minta kembali dengan bahasa kamu sendiri. Dokumen penting punya tempat, tanpa harus membongkar riwayat chat.",
              "Send files and photos to Satsy, then ask for them in your own words. Give important documents a home without digging through old chats."
            )}
          </p>
          <ul className="mt-8 flex flex-col gap-6">
            {benefits.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4">
                <Icon
                  className="mt-1 size-5 shrink-0 text-primary-text"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-h3 text-foreground">{title}</h3>
                  <p className="mt-1 max-w-[44ch] text-body text-muted-foreground">
                    {body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <PhonePreview
          mockup="files"
          alt={t(
            "Contoh chat: Satsy menemukan dan mengirim file proposal yang disimpan sebelumnya.",
            "Example chat in Indonesian: Satsy finds and sends a previously saved proposal file."
          )}
          caption={t(
            "Ilustrasi pencarian file lewat chat",
            "Illustrative file search, shown in Indonesian"
          )}
          className="mx-auto w-full max-w-64 md:max-w-72"
        />
      </div>
    </section>
  )
}
