import Link from "next/link"

import { SignInCta } from "@/components/landing/sign-in-cta"
import { PublicLanguageSwitcher } from "@/components/public-language-switcher"
import { translate, type SupportedLocale } from "@/lib/i18n"
import { ROUTES } from "@/lib/routes"

export function LandingHeader({ locale }: { locale: SupportedLocale }) {
  const links = [
    {
      href: `${ROUTES.landing}#pengingat`,
      label: translate(locale, "Pengingat", "Reminders"),
    },
    {
      href: `${ROUTES.landing}#tugas`,
      label: translate(locale, "Tugas", "Tasks"),
    },
    {
      href: `${ROUTES.landing}#file-tools`,
      label: translate(locale, "File & tools", "Files & tools"),
    },
    {
      href: `${ROUTES.landing}#paket`,
      label: translate(locale, "Paket", "Plans"),
    },
  ]

  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-6 px-6">
        <Link
          href={ROUTES.landing}
          className="font-heading text-h3 text-foreground"
        >
          Satsy
        </Link>

        <nav
          aria-label={translate(locale, "Bagian halaman", "Page sections")}
          className="hidden flex-1 lg:block"
        >
          <ul className="flex items-center gap-6">
            {links.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="text-label text-muted-foreground hover:text-primary-text"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <PublicLanguageSwitcher />
          <SignInCta className="hidden sm:inline-flex" />
        </div>
      </div>
    </header>
  )
}
