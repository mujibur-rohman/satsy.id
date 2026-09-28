import Link from "next/link"
import {
  ArrowUpRightIcon,
  DownloadIcon,
  KeyRoundIcon,
  ShieldCheckIcon,
  UserRoundCheckIcon,
} from "lucide-react"

import { Mascot } from "@/components/mascot"
import { translate, type SupportedLocale } from "@/lib/i18n"
import { ROUTES } from "@/lib/routes"

export function LandingSecurity({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const safeguards = [
    {
      icon: KeyRoundIcon,
      title: t("Akses sesuai pemilik akun", "Access tied to your account"),
      body: t(
        "Akses file diperiksa berdasarkan akunmu. Tautan unduhan file memiliki masa berlaku terbatas.",
        "File access is checked against your account. File download links expire after a limited time."
      ),
    },
    {
      icon: ShieldCheckIcon,
      title: t("Enkripsi untuk data tersimpan", "Encryption for stored data"),
      body: t(
        "Koneksi dilindungi TLS. Database dan lampiran juga dienkripsi saat tersimpan.",
        "Connections use TLS. The database and attachments are also encrypted at rest."
      ),
    },
    {
      icon: UserRoundCheckIcon,
      title: t("Data bukan untuk dijual", "Your data is not for sale"),
      body: t(
        "Sesuai kebijakan privasi, Satsy tidak menjual data pribadi dan tidak memakainya untuk melatih model AI.",
        "Under our privacy policy, Satsy does not sell personal data or use it to train AI models."
      ),
    },
    {
      icon: DownloadIcon,
      title: t("Kendali tetap di kamu", "You stay in control"),
      body: t(
        "Kebijakan kami mengacu pada UU Pelindungan Data Pribadi. Unduh salinan data atau hapus akun lewat dashboard.",
        "Our policy refers to Indonesia's Personal Data Protection Law. Download your data or delete your account from the dashboard."
      ),
    },
  ]
  return (
    <section
      id="keamanan"
      aria-labelledby="keamanan-title"
      className="scroll-mt-24 border-t border-border bg-secondary/20"
    >
      <div className="mx-auto grid max-w-5xl gap-12 px-6 py-16 md:grid-cols-[1fr_1.2fr]">
        <div>
          <Mascot
            pose="security"
            size={128}
            decorative
            className="mb-6 h-32 w-auto"
          />
          <h2 id="keamanan-title" className="text-h1 text-balance">
            {t(
              "Kamu titip data. Kami jaga kepercayaannya.",
              "Your data deserves care."
            )}
          </h2>
          <p className="mt-4 text-body-lg text-muted-foreground">
            {t(
              "File, foto, dan percakapanmu diproses untuk menjalankan permintaanmu. Kamu berhak tahu bagaimana semuanya dikelola.",
              "Your files, photos, and conversations are processed to handle your requests. You deserve to know how they are managed."
            )}
          </p>
          <Link
            href={ROUTES.privacyPolicy}
            className="mt-6 inline-flex min-h-11 items-center gap-2 text-label text-primary-text underline-offset-4 hover:underline"
          >
            {t("Baca kebijakan privasi", "Read our privacy policy")}
            <ArrowUpRightIcon className="size-4" aria-hidden="true" />
          </Link>
        </div>
        <div className="space-y-8">
          {safeguards.map(({ icon: Icon, title, body }) => (
            <div key={title} className="flex gap-4">
              <Icon
                aria-hidden="true"
                className="mt-1 size-5 shrink-0 text-primary-text"
              />
              <div>
                <h3 className="text-h3">{title}</h3>
                <p className="mt-2 text-body text-muted-foreground">{body}</p>
              </div>
            </div>
          ))}
          <p className="rounded-xl border border-border bg-card p-4 text-caption text-muted-foreground">
            {t(
              "Transparan dari awal: Satsy perlu membaca pesan untuk membantu, jadi isi data tidak terenkripsi ujung ke ujung. Konten yang relevan diproses bersama penyedia AI sesuai kebijakan privasi.",
              "For transparency: Satsy needs to read messages to help, so content is not end-to-end encrypted. Relevant content is processed with AI providers as described in our privacy policy."
            )}
          </p>
        </div>
      </div>
    </section>
  )
}
