import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingHowItWorks({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const steps = [
    {
      title: t("Pilih tempat chat", "Choose where to chat"),
      body: t(
        "Saat Satsy tersedia, masuk dengan Google lalu hubungkan Telegram. WhatsApp tersedia sesuai paketmu.",
        "When Satsy launches, sign in with Google and connect Telegram. WhatsApp is available with eligible plans."
      ),
    },
    {
      title: t("Ceritakan apa adanya", "Say it naturally"),
      body: t(
        "Tulis permintaan seperti ngobrol biasa. Satsy memahami maksud dan konteksnya.",
        "Write as you normally chat. Satsy understands your request and its context."
      ),
    },
    {
      title: t("Satsy kerjakan", "Satsy takes care of it"),
      body: t(
        "Pengingat dijadwalkan. Acara, tugas, file, transaksi, dan catatanmu tersimpan untuk dikelola lagi.",
        "Reminders get scheduled. Your events, tasks, files, transactions, and notes are saved for you to manage."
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
          {t("Dari satu pesan jadi tindakan", "From one message to action")}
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
