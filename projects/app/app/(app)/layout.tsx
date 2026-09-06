import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { requireDashboardSession } from "@/lib/auth/guard"
import { getQueryClient } from "@/lib/query/client"

/**
 * Satu-satunya penjaga rute dashboard. Halaman baru cukup diletakkan di dalam
 * grup `(app)` — tidak perlu mengulang pemeriksaan sesi dan onboarding.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const queryClient = getQueryClient()

  await requireDashboardSession(queryClient)

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DashboardShell>{children}</DashboardShell>
    </HydrationBoundary>
  )
}
