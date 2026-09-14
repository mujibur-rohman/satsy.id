import { CalendarDaysIcon } from "lucide-react"

import { translate, type SupportedLocale } from "@/lib/i18n"

/**
 * Contoh percakapan, bukan tangkapan layar produk. Ditulis sebagai markup biasa
 * supaya ikut tema gelap, ikut bahasa halaman, dan terbaca screen reader.
 */
export function LandingChatPreview({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)

  return (
    <figure className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
      <figcaption className="sr-only">
        {t(
          "Contoh percakapan dengan Satsy di chat",
          "Example conversation with Satsy in chat"
        )}
      </figcaption>

      <Bubble from="user" time="09.41" locale={locale}>
        {t(
          "besok jam 3 meeting sama klien di zoom, ingetin ya",
          "remind me about tomorrow's 3pm client meeting on Zoom"
        )}
      </Bubble>

      <Bubble from="satsy" time="09.41" locale={locale}>
        {t(
          "Oke. Acara besok 15.00, “Meeting klien (Zoom)”. Aku ingetin 30 menit sebelumnya.",
          "Got it. “Client meeting (Zoom)” tomorrow at 3:00 PM. I'll remind you 30 minutes beforehand."
        )}
      </Bubble>

      <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
        <CalendarDaysIcon
          className="size-4 shrink-0 text-mint"
          aria-hidden="true"
        />
        <span className="text-caption text-muted-foreground">
          {t(
            "Acara · Meeting klien (Zoom) · besok 15.00",
            "Event · Client meeting (Zoom) · tomorrow at 3:00 PM"
          )}
        </span>
      </div>

      <Bubble from="user" time="09.42" locale={locale}>
        {t(
          "catat juga: nomor pak Andi 0812-3456-7890",
          "also save: Mr. Andi's number is 0812-3456-7890"
        )}
      </Bubble>

      <Bubble from="satsy" time="09.42" locale={locale}>
        {t(
          "Tersimpan sebagai kontak. Tanya “nomor pak Andi” kapan pun kamu butuh.",
          "Saved as a contact. Ask for “Mr. Andi's number” whenever you need it."
        )}
      </Bubble>
    </figure>
  )
}

function Bubble({
  from,
  time,
  locale,
  children,
}: {
  from: "user" | "satsy"
  time: string
  locale: SupportedLocale
  children: React.ReactNode
}) {
  const mine = from === "user"

  return (
    <div
      className={
        mine
          ? "flex flex-col items-end gap-1"
          : "flex flex-col items-start gap-1"
      }
    >
      <p
        className={
          mine
            ? "max-w-[85%] rounded-2xl bg-primary px-4 py-2.5 text-body text-primary-foreground"
            : "max-w-[85%] rounded-2xl bg-secondary px-4 py-2.5 text-body text-secondary-foreground"
        }
      >
        <span className="sr-only">
          {mine ? translate(locale, "Kamu: ", "You: ") : "Satsy: "}
        </span>
        {children}
      </p>
      <span className="text-caption text-muted-foreground" data-numeric>
        {time}
      </span>
    </div>
  )
}
