import type { Metadata } from "next"
import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { ConnectionStatus } from "@/components/connection-status"
import { LinkedChannels } from "@/components/dashboard/linked-channels"
import { Mascot } from "@/components/mascot"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { loadSession } from "@/lib/auth/guard"
import { getQueryClient } from "@/lib/query/client"
import { channelsQuery } from "@/lib/query/options"

export const metadata: Metadata = {
  title: "Hari ini",
}

/**
 * Halaman pembuka dashboard (F10 §5). Isinya masih rangka: agenda, jatuh tempo,
 * dan tugas prioritas menyusul setelah daftar item dibangun.
 */
export default async function Page() {
  const queryClient = getQueryClient()
  const user = await loadSession(queryClient)

  await queryClient.prefetchQuery(channelsQuery())

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <header className="flex flex-col gap-2">
        <p className="text-caption text-muted-foreground">
          {today(user?.timezone)}
        </p>
        <h1 className="text-h1 text-foreground">
          {user ? `Halo, ${firstNameOf(user.displayName, user.email)}` : "Halo"}
        </h1>
      </header>

      <section
        aria-labelledby="agenda-judul"
        className="flex flex-col items-start gap-6 rounded-2xl border border-border bg-card p-6 shadow-card sm:flex-row sm:items-center sm:gap-8 sm:p-8"
      >
        <Mascot pose="sleeping" size={140} decorative className="h-28 w-auto" />

        <div className="flex flex-col items-start gap-3">
          <h2 id="agenda-judul" className="text-h2 text-foreground">
            Hari ini masih kosong
          </h2>
          <p className="max-w-[52ch] text-body text-pretty text-muted-foreground">
            Agenda, yang jatuh tempo, dan tugas prioritas muncul di sini. Kirim
            apa saja ke Satsy lewat chat, nanti ikut tampil.
          </p>
          <Button
            variant="outline"
            className="min-h-12"
            nativeButton={false}
            render={<a href="#kanal" />}
          >
            Lihat kanal tertaut
          </Button>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <Card id="kanal">
          <CardHeader>
            <CardTitle>Kanal tertaut</CardTitle>
            <CardDescription>
              Tempat Satsy menerima pesan dan mengirim pengingat kamu.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LinkedChannels />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Status sambungan</CardTitle>
            <CardDescription>
              Dashboard mengambil semua data lewat REST API, tanpa koneksi
              database dari sisi web.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ConnectionStatus />
          </CardContent>
        </Card>
      </div>
    </HydrationBoundary>
  )
}

/** Nama panggilan: kata pertama, atau bagian sebelum `@` kalau nama kosong. */
function firstNameOf(displayName: string | null, email: string) {
  const name = displayName?.trim().split(/\s+/)[0]

  return name || email.split("@")[0]
}

/** Tanggal hari ini di zona waktu pengguna, bukan zona waktu server. */
function today(timeZone: string | undefined) {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone,
    }).format(new Date())
  } catch {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(new Date())
  }
}
