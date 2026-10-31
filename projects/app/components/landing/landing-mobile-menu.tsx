"use client"

import { useEffect, useState } from "react"
import { ArrowUpRightIcon, MenuIcon, XIcon } from "lucide-react"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { PublicLanguageSwitcher } from "@/components/public-language-switcher"
import { ThemeToggle } from "@/components/theme-toggle"
import { translate, type SupportedLocale } from "@/lib/i18n"

type MenuLink = { href: string; label: string }

export function LandingMobileMenu({
  locale,
  links,
}: {
  locale: SupportedLocale
  links: MenuLink[]
}) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)")
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setOpen(false)
    }
    desktop.addEventListener("change", closeOnDesktop)
    return () => desktop.removeEventListener("change", closeOnDesktop)
  }, [])
  const t = (id: string, en: string) => translate(locale, id, en)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className="landing-menu-trigger"
        aria-label={t("Buka menu", "Open menu")}
      >
        <MenuIcon size={22} strokeWidth={1.7} aria-hidden="true" />
      </DialogTrigger>
      <DialogContent
        className="landing-mobile-menu-panel"
        showCloseButton={false}
      >
        <DialogClose
          className="landing-menu-close"
          aria-label={t("Tutup menu", "Close menu")}
        >
          <XIcon size={21} aria-hidden="true" />
        </DialogClose>
        <DialogTitle className="landing-menu-title">
          {t("Menu Satsy", "Satsy menu")}
        </DialogTitle>
        <nav aria-label={t("Navigasi seluler", "Mobile navigation")}>
          {[...links, { href: "/#faq", label: "FAQ" }].map(
            ({ href, label }) => (
              <a href={href} key={href} onClick={() => setOpen(false)}>
                {label}
                <ArrowUpRightIcon
                  size={22}
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </a>
            )
          )}
        </nav>
        <div className="landing-menu-preferences">
          <div>
            <span>{t("Bahasa", "Language")}</span>
            <PublicLanguageSwitcher />
          </div>
          <div>
            <span>{t("Tampilan", "Appearance")}</span>
            <ThemeToggle />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
