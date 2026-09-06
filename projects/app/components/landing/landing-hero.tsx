import { Mascot } from "@/components/mascot"
import { SignInCta } from "@/components/landing/sign-in-cta"

export function LandingHero() {
  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-12 sm:py-16">
      <div className="flex flex-col-reverse items-start gap-8 sm:flex-row sm:items-center sm:gap-12">
        <div className="flex flex-1 flex-col items-start gap-6">
          <p className="text-caption text-primary-text">
            Asisten pribadi di WhatsApp dan Telegram
          </p>

          <h1 className="text-display text-balance text-foreground">
            Titip apa aja, Satsy yang inget
          </h1>

          <p className="max-w-[52ch] text-body-lg text-pretty text-muted-foreground">
            Kirim pesan seperti biasa. Satsy merapikannya jadi pengingat, tugas,
            jadwal, dan catatan — lalu menegur kamu tepat waktu, di chat yang
            sama.
          </p>

          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <SignInCta />
            <a
              href="#cara-kerja"
              className="text-label text-primary-text underline-offset-4 hover:underline"
            >
              Lihat cara kerjanya
            </a>
          </div>

          <p className="text-caption text-muted-foreground">
            Gratis buat mulai · tanpa aplikasi baru · tanpa kata sandi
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
