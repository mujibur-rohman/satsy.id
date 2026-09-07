import type { Metadata, Viewport } from "next"
import { Baloo_2, Plus_Jakarta_Sans } from "next/font/google"

import "./globals.css"
import { Providers } from "@/components/providers"
import { htmlLanguage, translate } from "@/lib/i18n"
import { requestLocale } from "@/lib/i18n-server"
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

  return {
    title: {
      default: translate(
        locale,
        "Satsy — asisten pribadi di chat kamu",
        "Satsy — your personal assistant in chat"
      ),
      template: "%s · Satsy",
    },
    description: translate(
      locale,
      "Satsy mengurus pengingat, tugas, jadwal, catatan, dan dokumen kamu lewat WhatsApp dan Telegram.",
      "Satsy handles your reminders, tasks, schedule, notes, and documents through WhatsApp and Telegram."
    ),
  }
}

export const viewport: Viewport = {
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
      <body>
        <Providers locale={locale}>{children}</Providers>
      </body>
    </html>
  )
}
