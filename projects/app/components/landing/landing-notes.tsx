import { NotebookPenIcon, SearchIcon, TagsIcon, CheckIcon } from "lucide-react"

import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingNotes({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const benefits = [
    {
      icon: NotebookPenIcon,
      title: t("Titip ide lewat chat", "Save ideas in chat"),
      body: t(
        "Simpan ide, hasil diskusi, dan informasi penting saat terlintas. Kamu juga bisa menulis atau mengeditnya di dashboard.",
        "Save ideas, discussion notes, and important details as they come to mind. You can also write or edit notes in the dashboard."
      ),
    },
    {
      icon: TagsIcon,
      title: t("Rapikan dengan tag", "Organize with tags"),
      body: t(
        "Kelompokkan catatan menurut proyek atau topik agar lebih gampang ditelusuri.",
        "Group notes by project or topic to make them easier to browse."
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
              "Ide hari ini, bisa dicari lagi.",
              "Today’s ideas, ready to find again."
            )}
          </h2>
          <p className="mt-4 max-w-[48ch] text-body-lg text-pretty text-muted-foreground">
            {t(
              "Ada ide di tengah aktivitas? Kirim ke Satsy. Catatanmu tersimpan dan bisa ditemukan lagi saat waktunya dikerjakan.",
              "An idea comes up during your day? Send it to Satsy. Your notes are saved and ready to find when it’s time to work on them."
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
        <figure className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-card md:order-1">
          <figcaption className="border-b border-border px-5 py-4 text-caption text-muted-foreground">
            {t(
              "Contoh menyimpan dan mencari catatan",
              "Example of saving and finding a note"
            )}
          </figcaption>
          <div className="flex flex-col gap-6 p-5 sm:p-8">
            <p className="ml-auto max-w-[95%] rounded-2xl rounded-br-sm bg-primary px-4 py-3 text-body text-primary-foreground">
              <span className="sr-only">{t("Kamu: ", "You: ")}</span>
              {t(
                "Simpan ide konten kedai kopi: tips seduh, cerita petani, dan proses roasting. Tag konten ya.",
                "Save coffee shop content ideas: brewing tips, farmer stories, and the roasting process. Tag it content."
              )}
            </p>
            <div className="border-l border-border pl-5">
              <p className="flex items-center gap-2 text-caption text-success-text">
                <CheckIcon className="size-4 shrink-0" aria-hidden="true" />
                {t("Catatan tersimpan", "Note saved")}
              </p>
              <h3 className="mt-3 text-h3 text-foreground">
                {t("Ide konten kedai kopi", "Coffee shop content ideas")}
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-body text-muted-foreground">
                {[
                  t("Tips seduh kopi", "Coffee brewing tips"),
                  t("Cerita petani kopi", "Coffee farmer stories"),
                  t("Proses roasting", "The roasting process"),
                ].map((idea) => (
                  <li key={idea}>{idea}</li>
                ))}
              </ul>
              <p className="mt-4 text-caption text-primary-text">
                {t("#konten", "#content")}
              </p>
            </div>
          </div>
          <div className="border-t border-border bg-secondary/20 px-5 py-5 sm:px-8">
            <p className="mb-2 text-caption text-muted-foreground">
              {t("Saat butuh lagi, tanyakan:", "When you need it again, ask:")}
            </p>
            <blockquote className="flex items-start gap-3 text-body text-foreground">
              <SearchIcon
                className="mt-1 size-4 shrink-0 text-primary-text"
                aria-hidden="true"
              />
              {t(
                "“Ide promosi kedai kopi yang aku simpan apa saja?”",
                "“What coffee shop promotion ideas did I save?”"
              )}
            </blockquote>
          </div>
        </figure>
      </div>
    </section>
  )
}
