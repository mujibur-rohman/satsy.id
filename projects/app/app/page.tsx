import { redirect } from "next/navigation"
import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { ConnectionStatus } from "@/components/connection-status"
import { Mascot } from "@/components/mascot"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { loadSession, redirectIfOnboardingPending } from "@/lib/auth/guard"
import { getQueryClient } from "@/lib/query/client"

/** Alasan kegagalan yang dikirim `failureUrl()` di API. */
const AUTH_ERRORS: Record<string, string> = {
  missing_code: "Masuk lewat Google nggak selesai. Coba lagi dari awal.",
  sign_in_failed: "Masuk lewat Google gagal. Coba lagi dari awal.",
  access_denied:
    "Kamu membatalkan izin di Google. Coba lagi kalau berubah pikiran.",
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const queryClient = getQueryClient()
  const user = await loadSession(queryClient)

  // Belum selesai onboarding — tidak ada yang perlu dilihat di sini dulu.
  redirectIfOnboardingPending(user)

  // API mengembalikan `?signed_in=1&onboarded=1`. Keputusannya sudah diambil
  // di atas, jadi param itu dibuang supaya tidak menempel di URL.
  if (params.signed_in) {
    redirect("/")
  }

  const authError =
    typeof params.auth_error === "string" ? params.auth_error : null

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <main className="mx-auto flex min-h-svh w-full max-w-2xl flex-col justify-center gap-8 px-6 py-16">
        <header className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-8">
          <Mascot pose="waving" size={168} priority className="mascot-enter" />
          <div className="flex flex-col gap-3">
            <h1 className="text-display text-foreground">Satsy</h1>
            <p className="max-w-[70ch] text-body-lg text-muted-foreground">
              Asisten pribadi yang mengurus pengingat, tugas, jadwal, dan
              catatan kamu — langsung dari WhatsApp dan Telegram.
            </p>
          </div>
        </header>

        {authError ? (
          <Alert variant="destructive">
            <AlertTitle>Masuk nggak jadi</AlertTitle>
            <AlertDescription>
              {AUTH_ERRORS[authError] ??
                "Masuk lewat Google gagal. Coba lagi dari awal."}
            </AlertDescription>
          </Alert>
        ) : null}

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

        <p className="text-caption text-faint-foreground">
          Tekan <kbd>d</kbd> untuk berganti ke mode gelap.
        </p>
      </main>
    </HydrationBoundary>
  )
}
