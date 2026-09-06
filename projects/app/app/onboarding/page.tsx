import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { OnboardingFlow } from "@/components/onboarding/onboarding-flow"
import { loadSession, redirectIfOnboarded } from "@/lib/auth/guard"
import { getQueryClient } from "@/lib/query/client"
import { onboardingQuery } from "@/lib/query/options"
import { ROUTES } from "@/lib/routes"

export const metadata: Metadata = {
  title: "Onboarding",
}

export default async function Page() {
  const queryClient = getQueryClient()
  const user = await loadSession(queryClient)

  // Belum masuk — tombol masuknya ada di halaman depan, bukan di sini. Tanpa
  // ini SSR merender skeleton dulu, dan ajakan masuk baru muncul setelah klien
  // sempat kena 401.
  if (!user) {
    redirect(ROUTES.landing)
  }

  // Sudah selesai — dipulangkan di server, supaya tidak ada kedipan layar
  // onboarding sebelum klien sempat mengalihkan.
  redirectIfOnboarded(user)

  // Langkahnya diambil di server supaya layar yang benar sudah ada di HTML
  // pertama — tanpa kedip dari layar satu ke layar tiga.
  await queryClient.prefetchQuery(onboardingQuery())

  return (
    <main>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <OnboardingFlow />
      </HydrationBoundary>
    </main>
  )
}
