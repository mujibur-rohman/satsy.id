import Image from "next/image"
import {
  ArrowDownToLineIcon,
  FilesIcon,
  ImageIcon,
  PaperclipIcon,
} from "lucide-react"

import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingShowcase({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const features = [
    {
      id: "minta-file",
      icon: PaperclipIcon,
      image: "files",
      label: t("Minta file", "Find your files"),
      title: t(
        "Lupa naruhnya. Ingat siapa yang nyimpen.",
        "Forgot where it is? Satsy remembers."
      ),
      body: t(
        "Proposal kemarin, kontrak bulan lalu, atau dokumen penting. Tanya pakai bahasa kamu, tanpa membongkar riwayat chat.",
        "Yesterday's proposal, last month's contract, or an important document. Ask in your own words without digging through old chats."
      ),
      request: t(
        "Satsy, minta file proposal kemarin dong",
        "Satsy, send me yesterday's proposal"
      ),
      response: t(
        "Ini proposal yang kamu cari: Proposal proyek.pdf",
        "Here's your proposal: Proposal proyek.pdf"
      ),
      alt: t(
        "Mockup HP: Satsy menemukan dan mengirim file proposal lewat chat.",
        "Phone mockup in Indonesian: Satsy finds and sends a proposal through chat."
      ),
    },
    {
      id: "minta-foto",
      icon: ImageIcon,
      image: "photos",
      label: t("Minta foto", "Find your photos"),
      title: t(
        "Foto yang dicari, bukan scroll tanpa henti.",
        "Your photos, without the endless scrolling."
      ),
      body: t(
        "Titip foto ke Satsy, lalu minta lagi saat dibutuhkan. Dari kenangan liburan sampai foto struk, semuanya punya tempat.",
        "Save photos with Satsy and ask for them when you need them. From holiday memories to receipts, everything has a home."
      ),
      request: t(
        "Minta foto liburan di Bali dong",
        "Send me my Bali holiday photo"
      ),
      response: t(
        "Ini foto yang kamu simpan: Liburan Bali.jpg",
        "Here's your saved photo: Liburan Bali.jpg"
      ),
      alt: t(
        "Mockup HP: Satsy mengirim foto liburan Bali dan menyimpannya di folder Liburan.",
        "Phone mockup in Indonesian: Satsy returns a Bali holiday photo and saves it in a holiday folder."
      ),
    },
  ]
  const upcoming = [
    {
      id: "pdf-tools",
      icon: FilesIcon,
      image: "pdf",
      label: "PDF tools",
      title: t("Urus PDF sambil chatan.", "Sort out PDFs in your chat."),
      body: t(
        "Gabungkan dokumen, kompres ukuran file, atau ubah foto jadi PDF. Kirim bahannya, lalu bilang mau diapain.",
        "Merge documents, compress files, or turn photos into PDFs. Send your files and say what you need."
      ),
      request: t(
        "Gabungin dua PDF ini, terus kompres ya",
        "Merge these two PDFs, then compress them"
      ),
      alt: t(
        "Konsep PDF tools: dua PDF digabung lalu dikompres menjadi Proposal ringkas.pdf.",
        "PDF tools concept in Indonesian: two PDFs are merged and compressed into Proposal ringkas.pdf."
      ),
    },
    {
      id: "video-downloader",
      icon: ArrowDownToLineIcon,
      image: "downloader",
      label: "TikTok & Instagram downloader",
      title: t(
        "Kirim link. Simpan videonya.",
        "Send the link. Save the video."
      ),
      body: t(
        "Video TikTok atau Instagram Reels yang ingin disimpan? Kirim link ke Satsy, lalu terima videonya di percakapan yang sama.",
        "Want to save a TikTok video or Instagram Reel? Send Satsy the link and receive the video in the same conversation."
      ),
      request: t("Download video TikTok ini ya", "Download this TikTok video"),
      alt: t(
        "Konsep downloader: Satsy mengirim video resep kopi dari link TikTok dan menerima link Instagram Reels.",
        "Downloader concept in Indonesian: Satsy sends a coffee video from TikTok and accepts Instagram Reels links."
      ),
    },
  ]

  return (
    <section
      id="contoh-chat"
      aria-labelledby="contoh-chat-title"
      className="scroll-mt-24 border-t border-border bg-secondary/20"
    >
      <div className="mx-auto max-w-5xl px-6 py-16">
        <div className="max-w-2xl">
          <h2 id="contoh-chat-title" className="text-h1 text-balance">
            {t(
              "Satu chat, banyak yang beres.",
              "One chat. So much taken care of."
            )}
          </h2>
          <p className="mt-4 text-body-lg text-muted-foreground">
            {t(
              "Bukan cuma pengingat. Ini gambaran bagaimana Satsy bisa membantu urusan file, foto, dan konten sehari-hari.",
              "More than reminders. See how Satsy can help with everyday files, photos, and content."
            )}
          </p>
          <p className="mt-3 text-caption text-muted-foreground">
            {t(
              "Contoh percakapan berupa ilustrasi. PDF tools dan downloader masih dalam pengembangan.",
              "Conversations are illustrative. PDF tools and the downloader are in development."
            )}
          </p>
        </div>
        <nav
          aria-label={t("Contoh fitur", "Feature examples")}
          className="mt-8 flex flex-wrap gap-2"
        >
          {[...features, ...upcoming].map(({ id, label, icon: Icon }) => (
            <a
              key={id}
              href={`#${id}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-4xl border border-border bg-card px-4 py-2 text-label hover:border-border-strong hover:bg-secondary"
            >
              <Icon aria-hidden="true" className="size-4 text-primary-text" />
              {label}
            </a>
          ))}
        </nav>
        <div className="mt-12 space-y-16">
          {features.map(
            (
              { id, image, label, title, body, request, response, alt },
              index
            ) => (
              <article
                key={id}
                id={id}
                className="grid scroll-mt-24 items-center gap-8 md:grid-cols-2 md:gap-16"
              >
                <div className={index === 1 ? "md:order-2" : ""}>
                  <p className="text-label text-primary-text">{label}</p>
                  <h3 className="mt-4 text-h1 text-balance">{title}</h3>
                  <p className="mt-4 text-body-lg text-muted-foreground">
                    {body}
                  </p>
                  <blockquote className="mt-8 border-l-2 border-primary pl-6">
                    <p className="text-body-lg font-medium">“{request}”</p>
                    <p className="mt-3 text-body text-muted-foreground">
                      {response}
                    </p>
                  </blockquote>
                </div>
                <Image
                  src={`/landing/chat-${image}.webp`}
                  alt={alt}
                  width={1024}
                  height={1536}
                  sizes="(max-width: 420px) calc(100vw - 48px), 384px"
                  className="mx-auto h-auto w-full max-w-96 rounded-2xl"
                />
              </article>
            )
          )}
        </div>
        <div className="mt-16 grid gap-8 md:grid-cols-2">
          {upcoming.map(({ id, image, label, title, body, request, alt }) => (
            <article
              key={id}
              id={id}
              className="flex scroll-mt-24 flex-col overflow-hidden rounded-2xl border border-border bg-card"
            >
              <div className="flex flex-1 flex-col items-start p-6 sm:p-8">
                <span className="rounded-4xl bg-secondary px-3 py-1 text-caption text-primary-text">
                  {t("Segera hadir", "Coming soon")}
                </span>
                <p className="mt-4 text-label text-primary-text">{label}</p>
                <h3 className="mt-3 text-h1 text-balance">{title}</h3>
                <p className="mt-4 text-body text-muted-foreground">{body}</p>
                <p className="mt-6 text-label">“{request}”</p>
              </div>
              <Image
                src={`/landing/chat-${image}.webp`}
                alt={alt}
                width={1024}
                height={1536}
                sizes="(max-width: 420px) calc(100vw - 48px), 384px"
                className="mx-auto h-auto w-full max-w-96 rounded-t-2xl"
              />
              <p className="px-6 py-4 text-center text-caption text-muted-foreground">
                {t("Preview konsep fitur", "Feature concept preview")}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
