import Link from "next/link"

import { PublicLanguageSwitcher } from "@/components/public-language-switcher"
import { ComingSoonBadge } from "@/components/landing/coming-soon-badge"
import { ThemeToggle } from "@/components/theme-toggle"
import { translate, type SupportedLocale } from "@/lib/i18n"
import { ROUTES } from "@/lib/routes"

export function LandingHeader({ locale }: { locale: SupportedLocale }) {
  const links = [
    {
      href: `${ROUTES.landing}#cara-kerja`,
      label: translate(locale, "Cara kerja", "How it works"),
    },
    {
      href: `${ROUTES.landing}#fitur`,
      label: translate(locale, "Fitur", "Features"),
    },
    {
      href: `${ROUTES.landing}#paket`,
      label: translate(locale, "Paket", "Plans"),
    },
  ]

  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-4 px-4 sm:gap-6 sm:px-6">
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
          <ThemeToggle />
          <ComingSoonBadge locale={locale} compact />
        </div>
      </div>
    </header>
  )
}
