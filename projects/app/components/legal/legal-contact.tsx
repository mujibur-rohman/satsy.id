import { GlobeIcon, MailIcon, MapPinIcon } from "lucide-react"

import { translate, type SupportedLocale } from "@/lib/i18n"
import { LEGAL_CONTACT } from "@/lib/legal/contact"

/** Kotak kontak resmi, dipakai di akhir dokumen legal dan di tentang kami. */
export function LegalContact({ locale }: { locale: SupportedLocale }) {
  const rows = [
    {
      icon: MailIcon,
      label: "Email",
      href: `mailto:${LEGAL_CONTACT.email}`,
      value: LEGAL_CONTACT.email,
    },
    {
      icon: GlobeIcon,
      label: translate(locale, "Situs", "Website"),
      href: LEGAL_CONTACT.website,
      value: LEGAL_CONTACT.website.replace("https://", ""),
    },
  ]

  return (
    <dl className="flex flex-col gap-3 rounded-2xl border border-border bg-card px-5 py-4 shadow-card">
      <div className="flex items-start gap-3 py-2">
        <MapPinIcon
          aria-hidden="true"
          className="mt-1 size-4 shrink-0 text-muted-foreground"
        />
        <div>
          <dt className="text-caption text-muted-foreground">
            {translate(locale, "Pengelola layanan", "Service operator")}
          </dt>
          {/* <dd className="mt-1 text-label font-semibold text-foreground">
            {LEGAL_CONTACT.operator}
          </dd> */}
          <dd className="mt-1 text-body text-muted-foreground">
            {LEGAL_CONTACT.address}
          </dd>
        </div>
      </div>
      {rows.map((row) => (
        <div key={row.label} className="flex items-center gap-3">
          <row.icon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
          <dt className="sr-only">{row.label}</dt>
          <dd>
            <a
              href={row.href}
              className="inline-flex min-h-11 items-center text-label text-primary-text underline-offset-4 hover:underline"
            >
              {row.value}
            </a>
          </dd>
        </div>
      ))}
    </dl>
  )
}
