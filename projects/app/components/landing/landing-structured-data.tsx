import { translate, type SupportedLocale } from "@/lib/i18n"
import { plansFor } from "@/lib/plans"
import { SITE_NAME, SITE_URL, siteDescription } from "@/lib/site"

/**
 * JSON-LD untuk mesin pencari: siapa Satsy (Organization), nama situsnya
 * (WebSite), dan produknya (WebApplication, lengkap dengan harga paket).
 *
 * Tanpa `aggregateRating`: Google mensyaratkannya untuk rich result aplikasi,
 * tapi rating harus berasal dari ulasan asli. Jangan diisi angka karangan.
 */
export function LandingStructuredData({ locale }: { locale: SupportedLocale }) {
  const url = SITE_URL.toString()
  const plans = plansFor(locale)
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${url}#organization`,
        name: SITE_NAME,
        url,
        logo: new URL("/icon.png", SITE_URL).toString(),
      },
      {
        "@type": "WebSite",
        "@id": `${url}#website`,
        name: SITE_NAME,
        url,
        inLanguage: locale,
        publisher: { "@id": `${url}#organization` },
      },
      {
        "@type": "WebApplication",
        name: SITE_NAME,
        url,
        description: siteDescription(locale),
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Web, WhatsApp, Telegram",
        inLanguage: locale,
        publisher: { "@id": `${url}#organization` },
        offers: [plans.free, plans.small, plans.pro, plans.max].map((plan) => ({
          "@type": "Offer",
          name: plan.name,
          price: Number(plan.price.replace(/\D/g, "")),
          priceCurrency: "IDR",
          description: translate(
            locale,
            plan.tier === "free" ? "Gratis selamanya" : "Per bulan",
            plan.tier === "free" ? "Free forever" : "Per month"
          ),
        })),
      },
    ],
  }

  return (
    <script
      type="application/ld+json"
      // JSON.stringify tidak meng-escape "<"; ganti supaya isi tidak bisa
      // menutup tag script.
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(graph).replace(/</g, "\\u003c"),
      }}
    />
  )
}
