"use client"

import * as React from "react"
import { QueryClientProvider } from "@tanstack/react-query"

import { NavigationProgressProvider } from "@/components/navigation-progress"
import { LocaleProvider } from "@/components/locale-provider"
import { ThemeProvider } from "@/components/theme-provider"
import { ProductUIProvider } from "@/components/mantine/provider"
import { CompoundTooltipProvider } from "@/components/ui/compound-tooltip"
import { getQueryClient } from "@/lib/query/client"

const ReactQueryDevtools = React.lazy(() =>
  import("@tanstack/react-query-devtools").then((module) => ({
    default: module.ReactQueryDevtools,
  }))
)

export function Providers({
  children,
  locale,
}: {
  children: React.ReactNode
  locale: string
}) {
  // Bukan useState: `getQueryClient` sudah memberi singleton di browser dan
  // klien baru per permintaan di server.
  const queryClient = getQueryClient()

  return (
    <LocaleProvider locale={locale} syncDocumentLanguage={false}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <CompoundTooltipProvider>
            <ProductUIProvider>
              <NavigationProgressProvider>
                {children}
              </NavigationProgressProvider>
            </ProductUIProvider>
          </CompoundTooltipProvider>
        </ThemeProvider>
        {process.env.NODE_ENV === "development" ? (
          <React.Suspense fallback={null}>
            <ReactQueryDevtools initialIsOpen={false} />
          </React.Suspense>
        ) : null}
      </QueryClientProvider>
    </LocaleProvider>
  )
}
