import type { MetadataRoute } from "next"

import { PRIVACY_POLICY } from "@/lib/legal/privacy-policy"
import { TERMS } from "@/lib/legal/terms"
import { ROUTES } from "@/lib/routes"
import { SITE_URL } from "@/lib/site"

/** Hanya halaman publik yang boleh diindeks. */
export default function sitemap(): MetadataRoute.Sitemap {
  const url = (path: string) => new URL(path, SITE_URL).toString()

  return [
    { url: url(ROUTES.landing), changeFrequency: "weekly", priority: 1 },
    { url: url(ROUTES.about), changeFrequency: "monthly", priority: 0.6 },
    {
      url: url(ROUTES.privacyPolicy),
      lastModified: PRIVACY_POLICY.effectiveDate,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: url(ROUTES.terms),
      lastModified: TERMS.effectiveDate,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ]
}
