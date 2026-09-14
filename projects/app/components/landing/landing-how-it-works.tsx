import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingHowItWorks({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const steps = [
    {
      title: t("Sambungkan kanal", "Connect a channel"),
      body: t(
        "Masuk pakai Google, lalu tautkan WhatsApp atau Telegram.",
        "Sign in with Google, then connect WhatsApp or Telegram."
      ),
    },
    {
      title: t("Kirim apa adanya", "Say it naturally"),
      body: t(
        "Ketik seperti ngobrol ke teman. Nggak ada perintah yang perlu dihafal.",
        "Type the way you talk to a friend. No commands to memorize."
      ),
    },
    {
      title: t("Satsy yang urus", "Satsy takes it from there"),
      body: t(
        "Pengingat datang tepat waktu. File dan catatan siap saat diminta.",
        "Reminders arrive on time. Files and notes are ready when you ask."
      ),
    },
  ]

  return (
    <section
      id="cara-kerja"
      aria-labelledby="cara-kerja-judul"
      className="scroll-mt-24 border-t border-border"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-12">
        <h2 id="cara-kerja-judul" className="text-h2 text-foreground">
          {t("Mulai dalam semenit", "Up and running in a minute")}
        </h2>

        <ol className="grid gap-6 sm:grid-cols-3 sm:gap-8">
          {steps.map((step, index) => (
            <li key={step.title} className="flex items-start gap-4">
              <span
                aria-hidden="true"
                data-numeric
                className="flex size-8 shrink-0 items-center justify-center rounded-4xl bg-secondary font-heading text-label font-semibold text-primary-text"
              >
                {index + 1}
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="text-h3 text-foreground">{step.title}</h3>
                <p className="text-body text-pretty text-muted-foreground">
                  {step.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
