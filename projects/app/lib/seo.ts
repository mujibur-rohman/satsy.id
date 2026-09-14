import type { Metadata } from "next"

import type { SupportedLocale } from "@/lib/i18n"
import { ogLocale, SITE_NAME, siteTitle } from "@/lib/site"

const OG_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Satsy, asisten pribadi AI di WhatsApp dan Telegram",
}

/**
 * Metadata halaman publik yang boleh diindeks. Canonical dan og:url dipasang
 * per halaman karena nilai di layout akan diwariskan ke semua rute.
 *
 * `openGraph` di sini menimpa milik layout — termasuk og:image yang otomatis
 * datang dari `app/opengraph-image.tsx` — jadi field bersama dan gambarnya
 * dipasang ulang. Tanpa ini halaman selain beranda tidak punya pratinjau.
 */
export function publicPageMetadata({
  locale,
  path,
  title,
  description,
}: {
  locale: SupportedLocale
  path: string
  /** Kosongkan untuk halaman depan supaya judul default layout yang dipakai. */
  title?: string
  description: string
}): Metadata {
  const socialTitle = title ? `${title} · ${SITE_NAME}` : siteTitle(locale)

  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: socialTitle,
      description,
      url: path,
      locale: ogLocale(locale),
      images: [OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [OG_IMAGE],
    },
  }
}

/** Halaman milik akun: tidak pantas muncul di hasil pencarian. */
export const PRIVATE_ROBOTS: Metadata["robots"] = {
  index: false,
  follow: false,
}
