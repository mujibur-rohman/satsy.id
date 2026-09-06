import Link from "next/link"

import { Mascot } from "@/components/mascot"
import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col items-start justify-center gap-6 px-6 py-16">
      <Mascot pose="confused" size={168} decorative />

      <div className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">Halamannya nggak ketemu</h1>
        <p className="max-w-[70ch] text-body text-muted-foreground">
          Alamat yang kamu buka sudah pindah atau nggak pernah ada. Satsy juga
          bingung nyarinya.
        </p>
      </div>

      <Button nativeButton={false} render={<Link href="/" />}>
        Balik ke halaman depan
      </Button>
    </main>
  )
}
