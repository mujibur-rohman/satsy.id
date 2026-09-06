import { SignInCta } from "@/components/landing/sign-in-cta"

export function LandingCta() {
  return (
    <section aria-labelledby="ajakan-judul" className="border-t border-border">
      <div className="mx-auto w-full max-w-5xl px-6 py-12 sm:py-16">
        <div className="flex flex-col items-start gap-6 rounded-2xl bg-secondary px-6 py-10 sm:px-10">
          <div className="flex flex-col gap-3">
            <h2
              id="ajakan-judul"
              className="text-h1 text-balance text-foreground"
            >
              Coba titip satu hal hari ini
            </h2>
            <p className="max-w-[52ch] text-body-lg text-pretty text-muted-foreground">
              Masuk pakai Google, tautkan Telegram, lalu kirim satu pengingat.
              Sisanya urusan Satsy.
            </p>
          </div>

          <SignInCta />
        </div>
      </div>
    </section>
  )
}
