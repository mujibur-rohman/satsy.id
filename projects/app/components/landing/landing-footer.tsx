import Link from "next/link"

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
    <footer className="border-t border-border">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-8 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2">
          <p className="font-heading text-h3 text-foreground">Satsy</p>
          <p className="max-w-[60ch] text-caption text-muted-foreground">
            {translate(
              locale,
              "Asisten AI personal di chat yang membantu mengingat, mengatur keuangan, dan menemukan kembali hal penting.",
              "A personal AI assistant in chat that helps you remember, organize your finances, and find what matters."
            )}
          </p>
          <address className="max-w-[52ch] text-caption leading-relaxed text-muted-foreground not-italic">
            {/* <span className="block font-semibold text-foreground">
              {LEGAL_CONTACT?.operator}
            </span> */}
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
