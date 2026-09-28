import { BellRingIcon, Repeat2Icon } from "lucide-react"

import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingChatPreview({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)

  return (
    <figure className="flex min-w-0 flex-col gap-5 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-8">
      <figcaption className="text-caption text-muted-foreground">
        {t("Contoh pengingat berulang", "Example recurring reminder")}
      </figcaption>
      <p className="ml-auto max-w-[90%] rounded-2xl rounded-br-sm bg-primary px-4 py-3 text-body text-primary-foreground">
        <span className="sr-only">{t("Kamu: ", "You: ")}</span>
        {t(
          "Ingetin bayar internet setiap tanggal 5 jam 9 pagi",
          "Remind me to pay for internet on the 5th of each month at 9 AM"
        )}
      </p>
      <p className="mr-auto max-w-[90%] rounded-2xl rounded-bl-sm bg-secondary px-4 py-3 text-body text-secondary-foreground">
        <span className="sr-only">Satsy: </span>
        {t(
          "Aku ingatkan setiap tanggal 5 pukul 09.00 untuk bayar internet.",
          "I'll remind you to pay for internet on the 5th of each month at 9 AM."
        )}
      </p>
      <div className="mt-3 flex items-start gap-4 border-t border-border pt-6">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-success-tint text-success-text">
          <BellRingIcon className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-label font-semibold text-foreground">
            {t("Bayar internet", "Pay for internet")}
          </p>
          <p className="mt-1 flex items-center gap-2 text-caption text-muted-foreground">
            <Repeat2Icon className="size-4 shrink-0" aria-hidden="true" />
            {t("Setiap tanggal 5 · 09.00", "Every month on the 5th · 9 AM")}
          </p>
        </div>
      </div>
    </figure>
  )
}
