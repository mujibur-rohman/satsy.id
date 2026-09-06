import Link from "next/link"

import { SignInCta } from "@/components/landing/sign-in-cta"
import { ROUTES } from "@/lib/routes"

const LINKS = [
  { href: "#cara-kerja", label: "Cara kerja" },
  { href: "#yang-diurus", label: "Yang diurus" },
  { href: "#paket", label: "Paket" },
]

export function LandingHeader() {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-6 px-6">
        <Link
          href={ROUTES.landing}
          className="font-heading text-h3 text-foreground"
        >
          Satsy
        </Link>

        <nav aria-label="Bagian halaman" className="hidden flex-1 sm:block">
          <ul className="flex items-center gap-6">
            {LINKS.map((link) => (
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

        <div className="ml-auto sm:ml-0">
          <SignInCta />
        </div>
      </div>
    </header>
  )
}
