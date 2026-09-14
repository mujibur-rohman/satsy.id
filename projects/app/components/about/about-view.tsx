import Link from "next/link"

import { LegalContact } from "@/components/legal/legal-contact"
import { Mascot } from "@/components/mascot"
import { translate, type SupportedLocale } from "@/lib/i18n"
import { ROUTES } from "@/lib/routes"

export function AboutView({ locale }: { locale: SupportedLocale }) {
  const principles = [
    {
      title: translate(
        locale,
        "Ada di chat yang sudah kamu pakai",
        "In the chat you already use"
      ),
      body: translate(
        locale,
        "Nggak ada aplikasi baru yang harus dipasang dan dibiasakan. Telegram atau WhatsApp yang kamu buka tiap hari sudah cukup jadi pintunya.",
        "No new app to install and get used to. The Telegram or WhatsApp you open every day is the only door you need."
      ),
    },
    {
      title: translate(locale, "Jujur soal data", "Honest about data"),
      body: translate(
        locale,
        "Kami menyebut siapa saja yang ikut memproses datamu, apa yang tidak dienkripsi ujung ke ujung dan kenapa, serta cara mengekspor atau menghapus semuanya.",
        "We name everyone who processes your data, what isn't end-to-end encrypted and why, and how to export or delete all of it."
      ),
      link: {
        href: ROUTES.privacyPolicy,
        label: translate(
          locale,
          "Baca kebijakan privasi",
          "Read the privacy policy"
        ),
      },
    },
    {
      title: translate(
        locale,
        "Harga yang masuk akal",
        "Pricing that makes sense"
      ),
      body: translate(
        locale,
        "Gratis buat mulai, tanpa kartu kredit, dan tanpa penagihan otomatis. Kamu yang memutuskan kapan memperpanjang.",
        "Free to start, no credit card, and no automatic billing. You decide when to renew."
      ),
      link: {
        href: `${ROUTES.landing}#paket`,
        label: translate(locale, "Lihat paket", "See plans"),
      },
    },
  ]

  return (
    <>
      <section className="mx-auto w-full max-w-5xl px-6 py-12 sm:py-16">
        <div className="flex flex-col-reverse items-start gap-8 sm:flex-row sm:items-center sm:gap-12">
          <div className="flex flex-1 flex-col gap-4">
            <p className="text-caption text-primary-text">
              {translate(locale, "Tentang kami", "About us")}
            </p>
            <h1 className="text-h1 text-balance text-foreground sm:text-display">
              {translate(
                locale,
                "Biar kamu nggak perlu mengingat semuanya sendiri",
                "So you don't have to remember everything yourself"
              )}
            </h1>
            <p className="max-w-[56ch] text-body-lg text-pretty text-muted-foreground">
              {translate(
                locale,
                "Satsy adalah asisten pribadi di WhatsApp dan Telegram. Kamu cerita, Satsy merapikannya jadi pengingat, tugas, jadwal, catatan, dan kontak — lalu menegurmu tepat waktu.",
                "Satsy is a personal assistant on WhatsApp and Telegram. You tell it things, and Satsy organizes them into reminders, tasks, events, notes, and contacts — then nudges you at the right time."
              )}
            </p>
          </div>

          <Mascot
            pose="chatting"
            size={200}
            priority
            className="h-36 w-auto shrink-0 sm:h-52"
          />
        </div>
      </section>

      <section
        aria-labelledby="cerita-judul"
        className="border-t border-border"
      >
        <div className="mx-auto grid w-full max-w-5xl gap-10 px-6 py-12 sm:py-16 md:grid-cols-2 md:gap-16">
          <div className="flex flex-col gap-4">
            <h2 id="cerita-judul" className="text-h2 text-foreground">
              {translate(locale, "Kenapa Satsy ada", "Why Satsy exists")}
            </h2>
            <p className="max-w-[60ch] text-body text-pretty text-foreground">
              {translate(
                locale,
                "Yang sering bikin repot justru hal kecil: tagihan yang lupa dibayar, janji yang kelewat, nomor penting yang entah disimpan di mana. Aplikasi produktivitas yang bagus sudah banyak, tapi sering ditinggal karena harus dibuka dan diisi.",
                "The things that trip us up are usually small: a bill you forgot to pay, a missed appointment, an important number saved who-knows-where. There are plenty of good productivity apps, but they get abandoned because you have to open them and fill them in."
              )}
            </p>
            <p className="max-w-[60ch] text-body text-pretty text-foreground">
              {translate(
                locale,
                "Padahal ada satu aplikasi yang pasti kamu buka tiap hari: chat. Jadi Satsy tinggal di sana. Kirim pesan seperti ngobrol ke teman, dan urusan mengingatnya pindah ke Satsy.",
                "But there's one app you definitely open every day: chat. So that's where Satsy lives. Send a message like you're talking to a friend, and the remembering moves over to Satsy."
              )}
            </p>
          </div>

          <div className="flex flex-col gap-4">
            <h2 className="text-h2 text-foreground">
              {translate(locale, "Kenapa tupai", "Why a squirrel")}
            </h2>
            <p className="max-w-[60ch] text-body text-pretty text-foreground">
              {translate(
                locale,
                "Tupai itu gesit, dan punya kebiasaan menyimpan bekal sambil ingat persis di mana simpanannya. Dua sifat itu yang kami mau dari Satsy: cepat menangkap apa yang kamu titipkan, dan bisa menemukannya lagi saat kamu butuh.",
                "Squirrels are quick, and they stash food while remembering exactly where they put it. Those are the two traits we want in Satsy: quick to catch whatever you hand over, and able to find it again when you need it."
              )}
            </p>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="prinsip-judul"
        className="border-t border-border"
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-12 sm:py-16">
          <h2 id="prinsip-judul" className="text-h2 text-foreground">
            {translate(locale, "Yang kami pegang", "What we hold on to")}
          </h2>

          <ol className="grid gap-8 md:grid-cols-3 md:gap-10">
            {principles.map((principle, index) => (
              <li key={principle.title} className="flex flex-col gap-2">
                <span
                  aria-hidden="true"
                  data-numeric
                  className="font-heading text-h2 text-primary-text"
                >
                  {index + 1}
                </span>
                <h3 className="text-h3 text-foreground">{principle.title}</h3>
                <p className="text-body text-pretty text-muted-foreground">
                  {principle.body}
                </p>
                {principle.link ? (
                  <Link
                    href={principle.link.href}
                    className="inline-flex min-h-11 items-center text-label text-primary-text underline-offset-4 hover:underline"
                  >
                    {principle.link.label}
                  </Link>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        aria-labelledby="kontak-judul"
        className="border-t border-border"
      >
        <div className="mx-auto grid w-full max-w-5xl gap-6 px-6 py-12 sm:py-16 md:grid-cols-2 md:items-center md:gap-16">
          <div className="flex flex-col gap-3">
            <h2 id="kontak-judul" className="text-h2 text-foreground">
              {translate(locale, "Ngobrol sama kami", "Talk to us")}
            </h2>
            <p className="max-w-[52ch] text-body text-pretty text-muted-foreground">
              {translate(
                locale,
                "Ada pertanyaan, masukan, atau kendala dengan akun dan pembayaran? Kirim email, kami balas di hari kerja.",
                "Questions, feedback, or trouble with your account or payment? Send us an email and we'll reply on business days."
              )}
            </p>
          </div>
          <LegalContact locale={locale} />
        </div>
      </section>
    </>
  )
}
