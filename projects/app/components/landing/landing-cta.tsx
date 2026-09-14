import { Mascot } from "@/components/mascot"
import { SignInCta } from "@/components/landing/sign-in-cta"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingCta({ locale }: { locale: SupportedLocale }) {
  return (
    <section aria-labelledby="ajakan-judul" className="border-t border-border">
      <div className="mx-auto w-full max-w-5xl px-6 py-12 sm:py-16">
        <div className="flex flex-col items-start gap-8 rounded-2xl bg-secondary px-6 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-10">
          <div className="flex flex-col items-start gap-6">
            <div className="flex flex-col gap-3">
              <h2
                id="ajakan-judul"
                className="text-h1 text-balance text-foreground"
              >
                {translate(
                  locale,
                  "Coba titip satu hal hari ini",
                  "Hand off one thing today"
                )}
              </h2>
              <p className="max-w-[52ch] text-body-lg text-pretty text-muted-foreground">
                {translate(
                  locale,
                  "Masuk pakai Google, tautkan WhatsApp atau Telegram, lalu kirim satu pengingat atau file. Sisanya urusan Satsy.",
                  "Sign in with Google, connect WhatsApp or Telegram, then send one reminder or file. Satsy will handle the rest."
                )}
              </p>
            </div>

            <SignInCta />
          </div>

          <Mascot
            pose="celebrating"
            size={144}
            decorative
            className="h-36 w-auto self-center"
          />
        </div>
      </div>
    </section>
  )
}
