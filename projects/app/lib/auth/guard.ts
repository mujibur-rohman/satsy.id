import { redirect } from "next/navigation"
import type { QueryClient } from "@tanstack/react-query"

import type { CurrentUser } from "@/lib/api/types"
import { sessionQuery } from "@/lib/query/options"
import { ROUTES } from "@/lib/routes"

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
  return queryClient.fetchQuery(sessionQuery()).catch(() => null)
}

/** Rumah pengguna ini sekarang: landing, onboarding, atau dashboard. */
export function homeUrlFor(user: CurrentUser | null): string {
  if (!user) {
    return ROUTES.landing
  }

  return user.onboardedAt ? ROUTES.dashboard : ROUTES.onboarding
}

/** Onboarding belum selesai — tidak ada halaman dashboard yang boleh dibuka dulu. */
export function redirectIfOnboardingPending(user: CurrentUser | null): void {
  if (user && !user.onboardedAt) {
    redirect(ROUTES.onboarding)
  }
}

/** Kebalikannya: onboarding sudah selesai, tidak ada yang perlu ditanya lagi. */
export function redirectIfOnboarded(user: CurrentUser | null): void {
  if (user?.onboardedAt) {
    redirect(ROUTES.dashboard)
  }
}

/**
 * Penjaga tunggal untuk seluruh rute di grup `(app)`. Dipanggil sekali di
 * layout-nya, jadi halaman dashboard baru tidak perlu mengulang logikanya —
 * cukup diletakkan di dalam grup itu.
 */
export async function requireDashboardSession(
  queryClient: QueryClient
): Promise<CurrentUser> {
  const user = await loadSession(queryClient)

  if (!user) {
    redirect(ROUTES.landing)
  }

  redirectIfOnboardingPending(user)

  return user
}
