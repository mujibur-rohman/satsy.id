import { NotebookPenIcon, SearchIcon, TagsIcon } from "lucide-react"

import { LandingNotesPreview } from "@/components/landing/landing-notes-preview"

import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingNotes({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const benefits = [
    {
      icon: NotebookPenIcon,
      title: t("Simpan detail lewat chat", "Save details in chat"),
      body: t(
        "Titip nomor rekening, alamat, atau informasi penting lain. Kamu juga bisa menulis dan mengeditnya di dashboard.",
        "Keep account numbers, addresses, and other important details. You can also write and edit them in the dashboard."
      ),
    },
    {
      icon: TagsIcon,
      title: t("Rapikan dengan tag", "Organize with tags"),
      body: t(
        "Kelompokkan catatan menurut kebutuhan agar lebih gampang ditelusuri.",
        "Group notes by purpose so they are easier to browse."
      ),
    },
    {
      icon: SearchIcon,
      title: t("Cari dengan bahasamu", "Find it in your own words"),
      body: t(
        "Tanya lagi berdasarkan isi atau konteksnya, tanpa harus mengingat judul catatan persis.",
        "Ask again using the content or context, without remembering the exact note title."
      ),
    },
  ]

  return (
    <section
      id="catatan"
      aria-labelledby="catatan-judul"
      className="scroll-mt-24 border-t border-border"
    >
      <div className="mx-auto grid max-w-5xl grid-cols-1 items-center gap-12 px-6 py-16 md:grid-cols-2 md:gap-16">
        <div className="min-w-0 md:order-2">
          <p className="text-label text-primary-text">
            {t("06 / Catatan", "06 / Notes")}
          </p>
          <h2
            id="catatan-judul"
            className="mt-3 text-h1 text-balance text-foreground"
          >
            {t(
              "Detail penting, nggak perlu dihafal.",
              "Important details, ready when you need them."
            )}
          </h2>
          <p className="mt-4 max-w-[48ch] text-body-lg text-pretty text-muted-foreground">
            {t(
              "Nomor rekening atau detail lain yang sering dicari bisa kamu simpan lewat chat. Saat butuh lagi, tanya Satsy atau buka catatannya di dashboard.",
              "Save account numbers and other details you often look up through chat. Ask Satsy later or find them in your dashboard."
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
                  <p className="mt-1 text-body text-muted-foreground">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0 md:order-1">
          <LandingNotesPreview locale={locale} />
        </div>
      </div>
    </section>
  )
}
