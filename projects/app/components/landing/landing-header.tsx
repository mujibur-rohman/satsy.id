import Link from "@/components/app-link"
import { LandingMobileMenu } from "@/components/landing/landing-mobile-menu"

import { PublicLanguageSwitcher } from "@/components/public-language-switcher"
import { SignInCta } from "@/components/landing/sign-in-cta"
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
    <header className="landing-header">
      <a className="landing-skip" href="#konten">
        {translate(locale, "Lewati ke konten", "Skip to content")}
      </a>
      <div className="landing-container landing-header-inner">
        <Link href={ROUTES.landing} className="landing-wordmark">
          Satsy
        </Link>

        <nav
          aria-label={translate(locale, "Bagian halaman", "Page sections")}
          className="landing-header-nav"
        >
          <ul className="flex items-center gap-7">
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

        <div className="landing-header-controls">
          <div className="landing-desktop-preferences">
            <PublicLanguageSwitcher />
            <ThemeToggle />
          </div>
          <SignInCta compact />
          <LandingMobileMenu locale={locale} links={links} />
        </div>
      </div>
    </header>
  )
}
