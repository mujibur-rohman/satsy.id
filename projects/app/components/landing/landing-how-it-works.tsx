import { CalendarDaysIcon } from "lucide-react"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingHowItWorks({ locale }: { locale: SupportedLocale }) {
  const steps = [
    {
      title: translate(locale, "Sambungkan kanal", "Connect a channel"),
      body: translate(
        locale,
        "Masuk pakai Google, lalu tautkan Telegram atau WhatsApp. Sekali saja, kurang dari semenit.",
        "Sign in with Google, then connect Telegram or WhatsApp. Do it once in under a minute."
      ),
    },
    {
      title: translate(locale, "Kirim apa adanya", "Say it naturally"),
      body: translate(
        locale,
        "Ketik seperti kamu ngomong ke teman. Nggak ada format, nggak ada perintah yang harus dihafal.",
        "Type the way you talk to a friend. No formats or commands to memorize."
      ),
    },
    {
      title: translate(locale, "Satsy yang ingetin", "Satsy follows up"),
      body: translate(
        locale,
        "Pengingatnya datang di chat yang sama, tepat saat kamu membutuhkannya.",
        "Your reminder arrives in the same chat, right when you need it."
      ),
    },
  ]

  return (
    <section
      id="cara-kerja"
      aria-labelledby="cara-kerja-judul"
      className="border-t border-border"
    >
      <div className="mx-auto grid w-full max-w-5xl gap-10 px-6 py-12 sm:py-16 md:grid-cols-2 md:items-center md:gap-16">
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <h2 id="cara-kerja-judul" className="text-h1 text-foreground">
              {translate(locale, "Semudah ngobrol", "As easy as chatting")}
            </h2>
            <p className="max-w-[52ch] text-body text-pretty text-muted-foreground">
              {translate(
                locale,
                "Nggak ada dashboard yang harus dibuka tiap hari dan nggak ada kolom yang harus diisi. Cukup chat.",
                "No dashboard to open every day and no forms to fill out. Just chat."
              )}
            </p>
          </div>

          <ol className="flex flex-col gap-6">
            {steps.map((step, index) => (
              <li key={step.title} className="flex items-start gap-4">
                <span
                  aria-hidden="true"
                  data-numeric
                  className="flex size-8 shrink-0 items-center justify-center rounded-4xl bg-secondary font-heading text-label font-semibold text-primary-text"
                >
                  {index + 1}
                </span>
                <div className="flex flex-col gap-1">
                  <h3 className="text-h3 text-foreground">{step.title}</h3>
                  <p className="max-w-[46ch] text-body text-pretty text-muted-foreground">
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <ChatPreview locale={locale} />
      </div>
    </section>
  )
}

/**
 * Contoh percakapan, bukan tangkapan layar produk. Ditulis sebagai markup biasa
 * supaya ikut tema gelap dan tetap terbaca screen reader.
 */
function ChatPreview({ locale }: { locale: SupportedLocale }) {
  return (
    <figure className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
      <figcaption className="sr-only">
        {translate(
          locale,
          "Contoh percakapan dengan Satsy di chat",
          "Example conversation with Satsy in chat"
        )}
      </figcaption>

      <Bubble from="user" time="09.41" locale={locale}>
        {translate(
          locale,
          "besok jam 3 meeting sama klien di zoom, ingetin ya",
          "remind me about tomorrow's 3pm client meeting on Zoom"
        )}
      </Bubble>

      <Bubble from="satsy" time="09.41" locale={locale}>
        {translate(
          locale,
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
          {translate(
            locale,
            "Acara · Meeting klien (Zoom) · besok 15.00",
            "Event · Client meeting (Zoom) · tomorrow at 3:00 PM"
          )}
        </span>
      </div>

      <Bubble from="user" time="09.42" locale={locale}>
        {translate(
          locale,
          "catat juga: nomor pak Andi 0812-3456-7890",
          "also save: Mr. Andi's number is 0812-3456-7890"
        )}
      </Bubble>

      <Bubble from="satsy" time="09.42" locale={locale}>
        {translate(
          locale,
          "Tersimpan sebagai kontak. Tinggal bilang “nomor pak Andi” kapan pun kamu butuh.",
          "Saved as a contact. Just ask for “Mr. Andi's number” whenever you need it."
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
