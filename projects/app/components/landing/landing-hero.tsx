import Image from "next/image"
import { Mascot } from "@/components/mascot"
import { SignInCta } from "@/components/landing/sign-in-cta"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingHero({ locale }: { locale: SupportedLocale }) {
  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-12 sm:py-16">
      <div className="grid items-center gap-8 md:grid-cols-[1.2fr_1fr] md:gap-12">
        <div className="flex flex-1 flex-col items-start gap-6">
          <p className="text-caption text-primary-text">
            {translate(
              locale,
              "Asisten pribadi di WhatsApp dan Telegram",
              "Your personal assistant on WhatsApp and Telegram"
            )}
          </p>

          <h1 className="text-display text-balance text-foreground">
            {translate(
              locale,
              "Butuh apa? Chat Satsy aja.",
              "Need something? Just ask Satsy."
            )}
          </h1>

          <p className="max-w-[52ch] text-body-lg text-pretty text-muted-foreground">
            {translate(
              locale,
              "Minta file, cari foto, dan titip hal penting. Kenalan juga dengan rencana PDF tools dan downloader, semua lewat chat.",
              "Find files, retrieve photos, and save what matters. Explore upcoming PDF tools and video downloads, all through chat."
            )}
          </p>

          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <SignInCta />
            <a
              href="#contoh-chat"
              className="inline-flex min-h-11 items-center text-label text-primary-text underline-offset-4 hover:underline"
            >
              {translate(locale, "Lihat contoh chat", "Explore the chats")}
            </a>
          </div>

          <p className="text-caption text-muted-foreground">
            {translate(
              locale,
              "Gratis buat mulai. Tanpa aplikasi baru.",
              "Free to start. No new app needed."
            )}
          </p>
        </div>

        <figure className="relative mx-auto w-full max-w-80 md:max-w-96">
          <Image
            src="/landing/chat-files.webp"
            alt={translate(
              locale,
              "Contoh chat: meminta proposal kemarin, lalu Satsy mengirim Proposal proyek.pdf.",
              "Example chat: ask for yesterday's proposal and Satsy returns Proposal proyek.pdf. The mockup is in Indonesian."
            )}
            width={1024}
            height={1536}
            sizes="(max-width: 767px) 320px, 384px"
            preload
            className="h-auto w-full rounded-2xl"
          />
          <Mascot
            pose="waving"
            size={112}
            decorative
            className="absolute -bottom-4 -left-4 h-28 w-auto mascot-enter"
          />
          <figcaption className="mt-4 text-center text-caption text-muted-foreground">
            {translate(
              locale,
              "Ilustrasi percakapan dengan Satsy",
              "Illustrative conversation with Satsy"
            )}
          </figcaption>
        </figure>
      </div>
    </section>
  )
}
