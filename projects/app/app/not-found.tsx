import Link from "@/components/app-link"

import { Mascot } from "@/components/mascot"
import { Localized } from "@/components/localized"
import { PublicLanguageSwitcher } from "@/components/public-language-switcher"
import { buttonVariants } from "@/components/ui/button"

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col items-start justify-center gap-6 px-6 py-16">
      <PublicLanguageSwitcher className="self-end" />
      <Mascot pose="confused" size={168} decorative />

      <div className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">
          <Localized
            id="Halamannya nggak ketemu"
            en="We couldn't find that page"
          />
        </h1>
        <p className="max-w-[70ch] text-body text-muted-foreground">
          <Localized
            id="Alamat yang kamu buka sudah pindah atau nggak pernah ada. Satsy juga bingung nyarinya."
            en="The address you opened has moved or never existed. Even Satsy can't find it."
          />
        </p>
      </div>

      <Link href="/" className={buttonVariants()}>
        <Localized id="Balik ke halaman depan" en="Back to the home page" />
      </Link>
    </main>
  )
}
