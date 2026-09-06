import type { Metadata, Viewport } from "next"
import { Baloo_2, Plus_Jakarta_Sans } from "next/font/google"

import "./globals.css"
import { Providers } from "@/components/providers"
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

export const metadata: Metadata = {
  title: {
    default: "Satsy — asisten pribadi di chat kamu",
    template: "%s · Satsy",
  },
  description:
    "Satsy mengurus pengingat, tugas, jadwal, catatan, dan dokumen kamu lewat WhatsApp dan Telegram.",
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fff6ec" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1310" },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={cn("antialiased", fontSans.variable, fontHeading.variable)}
    >
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
