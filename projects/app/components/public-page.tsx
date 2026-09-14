import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { LandingFooter } from "@/components/landing/landing-footer"
import { LandingHeader } from "@/components/landing/landing-header"
import { loadSession } from "@/lib/auth/guard"
import type { SupportedLocale } from "@/lib/i18n"
import { getQueryClient } from "@/lib/query/client"

/**
 * Kerangka halaman publik di luar halaman depan (tentang kami, dokumen legal).
 * Header dan footer sama dengan halaman depan; sesi di-prefetch supaya tombol
 * masuk di header sudah benar sejak render pertama.
 */
export async function PublicPage({
  locale,
  children,
}: {
  locale: SupportedLocale
  children: React.ReactNode
}) {
  const queryClient = getQueryClient()
  await loadSession(queryClient)

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <LandingHeader locale={locale} />
      <main>{children}</main>
      <LandingFooter locale={locale} />
    </HydrationBoundary>
  )
}
