import { redirect } from "next/navigation"
import type { QueryClient } from "@tanstack/react-query"

import type { CurrentUser } from "@/lib/api/types"
import { sessionQuery } from "@/lib/query/options"

/**
 * Ke mana pengguna diarahkan setelah masuk.
 *
 * API sengaja tidak tahu tabel rute dashboard — `landingUrl()` cuma
 * mengembalikan `signed_in` dan `onboarded` lalu menyerahkan keputusannya ke
 * sini. Param itu tidak dipercaya sebagai sumber kebenaran: pengguna bisa
 * membuka `/` dari bookmark tanpa param apa pun, jadi yang dibaca adalah
 * `onboardedAt` di sesi.
 */
export async function loadSession(
  queryClient: QueryClient
): Promise<CurrentUser | null> {
  // API tidak terjangkau bukan berarti belum masuk — tapi untuk keputusan
  // pengalihan, keduanya sama-sama "belum ada jawaban pasti", dan halaman
  // depan yang menangani sisanya.
  return queryClient.fetchQuery(sessionQuery()).catch(() => null)
}

/** Onboarding belum selesai — tidak ada halaman lain yang boleh dibuka dulu. */
export function redirectIfOnboardingPending(user: CurrentUser | null): void {
  if (user && !user.onboardedAt) {
    redirect("/onboarding")
  }
}

/** Kebalikannya: onboarding sudah selesai, tidak ada yang perlu ditanya lagi. */
export function redirectIfOnboarded(user: CurrentUser | null): void {
  if (user?.onboardedAt) {
    redirect("/")
  }
}
