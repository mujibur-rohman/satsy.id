import Link from "@/components/app-link"

import { translate, type SupportedLocale } from "@/lib/i18n"
import { LEGAL_CONTACT } from "@/lib/legal/contact"
import { ROUTES } from "@/lib/routes"

export function LandingFooter({ locale }: { locale: SupportedLocale }) {
  const links = [
    {
      href: ROUTES.about,
      label: translate(locale, "Tentang kami", "About us"),
    },
    {
      href: ROUTES.privacyPolicy,
      label: translate(locale, "Kebijakan privasi", "Privacy policy"),
    },
    {
      href: ROUTES.terms,
      label: translate(locale, "Syarat & ketentuan", "Terms & conditions"),
    },
  ]

  return (
    <footer className="landing-footer">
      <div className="landing-container flex flex-col gap-6 py-9 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2">
          <p className="landing-wordmark">Satsy</p>
          <p className="max-w-[60ch] text-caption text-muted-foreground">
            {translate(
              locale,
              "Teman satset untuk urusan sehari-hari.",
              "Your everyday get-things-done companion."
            )}
          </p>
          <address className="max-w-[52ch] text-caption leading-relaxed text-muted-foreground not-italic">
            <span className="block font-semibold text-foreground">
              {LEGAL_CONTACT.operator}
            </span>
            {LEGAL_CONTACT.address}
          </address>
          <p className="text-caption text-muted-foreground" data-numeric>
            © 2026 Satsy
          </p>
        </div>

        <nav aria-label={translate(locale, "Informasi", "Information")}>
          <ul className="flex flex-col sm:items-end">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex min-h-11 items-center text-label text-muted-foreground hover:text-primary-text"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  )
}
