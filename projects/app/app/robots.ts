import type { MetadataRoute } from "next"

import { ROUTES } from "@/lib/routes"
import { SITE_URL } from "@/lib/site"

/**
 * Halaman publik boleh dirayapi. Halaman akun dan tautan file bersama ditutup:
 * isinya privat, dan tanpa sesi mereka cuma mengalihkan ke halaman depan.
 * Setiap halaman itu juga memasang `noindex` sebagai lapis kedua.
 */
export default function robots(): MetadataRoute.Robots {
  const privatePaths = [
    ROUTES.onboarding,
    ROUTES.dashboard,
    ROUTES.reminders,
    ROUTES.tasks,
    ROUTES.notes,
    ROUTES.events,
    ROUTES.contacts,
    ROUTES.files,
    ROUTES.search,
    ROUTES.settings,
    ROUTES.privacy,
    ROUTES.subscription,
    ROUTES.checkout,
    "/f/",
  ]

  return {
    rules: { userAgent: "*", allow: "/", disallow: privatePaths },
    sitemap: new URL("/sitemap.xml", SITE_URL).toString(),
    host: SITE_URL.origin,
  }
}
