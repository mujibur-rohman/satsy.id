import type { Metadata, Viewport } from "next"
import { ColorSchemeScript } from "@mantine/core"
import { Baloo_2, Plus_Jakarta_Sans } from "next/font/google"

import "./globals.css"
import { Providers } from "@/components/providers"
import { htmlLanguage } from "@/lib/i18n"
import { requestLocale } from "@/lib/i18n-server"
import {
  ogLocale,
  SITE_NAME,
  SITE_URL,
  siteDescription,
  siteTitle,
} from "@/lib/site"
import { cn } from "@/lib/utils"

// Display & heading. Huruf bulat dan hangat.
const fontHeading = Baloo_2({
  subsets: ["latin"],
  variable: "--font-baloo-2",
  display: "swap",
})

// Body & UI. Bersih, sangat terbaca, dibuat untuk konteks Indonesia.
const fontSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
})

export async function generateMetadata(): Promise<Metadata> {
  const locale = await requestLocale()
  const title = siteTitle(locale)
  const description = siteDescription(locale)

  return {
    metadataBase: SITE_URL,
    applicationName: SITE_NAME,
    title: { default: title, template: "%s · Satsy" },
    description,
    // Canonical dan og:url sengaja tidak di sini: nilai di layout diwariskan
    // ke semua halaman. Halaman publik memasangnya lewat `publicPageMetadata`.
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title,
      description,
      locale: ogLocale(locale),
    },
    twitter: { card: "summary_large_image", title, description },
    formatDetection: { telephone: false, email: false, address: false },
  }
}

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fff6ec" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1310" },
  ],
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const locale = await requestLocale()

  return (
    <html
      lang={htmlLanguage(locale)}
      suppressHydrationWarning
      className={cn("antialiased", fontSans.variable, fontHeading.variable)}
    >
      <head>
        <ColorSchemeScript defaultColorScheme="auto" localStorageKey="theme" />
      </head>
      <body>
        <Providers locale={locale}>{children}</Providers>
      </body>
    </html>
  )
}
