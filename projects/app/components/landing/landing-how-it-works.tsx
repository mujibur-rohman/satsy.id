import { CalendarDaysIcon } from "lucide-react"

const STEPS = [
  {
    title: "Sambungkan kanal",
    body: "Masuk pakai Google, lalu tautkan Telegram atau WhatsApp. Sekali saja, kurang dari semenit.",
  },
  {
    title: "Kirim apa adanya",
    body: "Ketik seperti kamu ngomong ke teman. Nggak ada format, nggak ada perintah yang harus dihafal.",
  },
  {
    title: "Satsy yang ingetin",
    body: "Pengingatnya datang di chat yang sama, plus brief pagi kalau kamu mau dibangunkan dengan rencana harimu.",
  },
]

export function LandingHowItWorks() {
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
              Semudah ngobrol
            </h2>
            <p className="max-w-[52ch] text-body text-pretty text-muted-foreground">
              Nggak ada dashboard yang harus dibuka tiap hari dan nggak ada
              kolom yang harus diisi. Cukup chat.
            </p>
          </div>

          <ol className="flex flex-col gap-6">
            {STEPS.map((step, index) => (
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

        <ChatPreview />
      </div>
    </section>
  )
}

/**
 * Contoh percakapan, bukan tangkapan layar produk. Ditulis sebagai markup biasa
 * supaya ikut tema gelap dan tetap terbaca screen reader.
 */
function ChatPreview() {
  return (
    <figure className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
      <figcaption className="sr-only">
        Contoh percakapan dengan Satsy di chat
      </figcaption>

      <Bubble from="user" time="09.41">
        besok jam 3 meeting sama klien di zoom, ingetin ya
      </Bubble>

      <Bubble from="satsy" time="09.41">
        Oke. Acara besok 15.00, “Meeting klien (Zoom)”. Aku ingetin 30 menit
        sebelumnya.
      </Bubble>

      <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
        <CalendarDaysIcon
          className="size-4 shrink-0 text-mint"
          aria-hidden="true"
        />
        <span className="text-caption text-muted-foreground">
          Acara · Meeting klien (Zoom) · besok 15.00
        </span>
      </div>

      <Bubble from="user" time="09.42">
        catat juga: nomor pak Andi 0812-3456-7890
      </Bubble>

      <Bubble from="satsy" time="09.42">
        Tersimpan sebagai kontak. Tinggal bilang “nomor pak Andi” kapan pun kamu
        butuh.
      </Bubble>
    </figure>
  )
}

function Bubble({
  from,
  time,
  children,
}: {
  from: "user" | "satsy"
  time: string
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
        <span className="sr-only">{mine ? "Kamu: " : "Satsy: "}</span>
        {children}
      </p>
      <span className="text-caption text-muted-foreground" data-numeric>
        {time}
      </span>
    </div>
  )
}
