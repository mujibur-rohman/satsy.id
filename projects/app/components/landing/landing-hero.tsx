import { Mascot } from "@/components/mascot"
import { SignInCta } from "@/components/landing/sign-in-cta"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingHero({ locale }: { locale: SupportedLocale }) {
  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-12 sm:py-16">
      <div className="flex flex-col-reverse items-start gap-8 sm:flex-row sm:items-center sm:gap-12">
        <div className="flex flex-1 flex-col items-start gap-6">
          <p className="text-caption text-primary-text">
            {translate(
              locale,
              "Asisten pribadi di WhatsApp dan Telegram",
              "Your personal assistant on WhatsApp and Telegram"
            )}
          </p>

          <h1 className="text-display text-balance text-foreground">
            {translate(
              locale,
              "Titip apa aja, Satsy yang inget",
              "Tell Satsy anything. It won't forget."
            )}
          </h1>

          <p className="max-w-[52ch] text-body-lg text-pretty text-muted-foreground">
            {translate(
              locale,
              "Kirim pesan seperti biasa. Satsy merapikannya jadi pengingat, tugas, jadwal, dan catatan — lalu menegur kamu tepat waktu, di chat yang sama.",
              "Send a message as usual. Satsy turns it into a reminder, task, event, or note—then follows up at the right time in the same chat."
            )}
          </p>

          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <SignInCta />
            <a
              href="#cara-kerja"
              className="text-label text-primary-text underline-offset-4 hover:underline"
            >
              {translate(locale, "Lihat cara kerjanya", "See how it works")}
            </a>
          </div>

          <p className="text-caption text-muted-foreground">
            {translate(
              locale,
              "Gratis buat mulai · tanpa aplikasi baru · tanpa kata sandi",
              "Free to start · no new app · no password"
            )}
          </p>
        </div>

        <Mascot
          pose="waving"
          size={220}
          priority
          className="h-40 w-auto shrink-0 mascot-enter sm:h-56"
        />
      </div>
    </section>
  )
}
