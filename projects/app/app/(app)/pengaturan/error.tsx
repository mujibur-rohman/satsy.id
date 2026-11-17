"use client"

import { Button } from "@/components/mantine/primitives"

export default function Error({ reset }: { reset: () => void }) {
  return (
    <div className="flex max-w-xl flex-col items-start gap-4">
      <div>
        <h1 className="text-h2 text-foreground">
          Pengaturan belum bisa dimuat
        </h1>
        <p className="mt-2 text-body text-muted-foreground">
          Periksa koneksi, lalu coba lagi.
        </p>
      </div>
      <Button type="button" onClick={reset}>
        Coba lagi
      </Button>
    </div>
  )
}
