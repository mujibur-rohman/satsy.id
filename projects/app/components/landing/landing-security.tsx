import Link from "@/components/app-link"
import {
  ArrowUpRightIcon,
  DownloadIcon,
  LockKeyholeIcon,
  ShieldCheckIcon,
} from "lucide-react"
import { Mascot } from "@/components/mascot"
import { LandingReveal } from "@/components/landing/landing-reveal"
import { translate, type SupportedLocale } from "@/lib/i18n"
import { ROUTES } from "@/lib/routes"

export function LandingSecurity({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  return (
    <section
      id="keamanan"
      aria-label={t(
        "Kamu titip data. Kami jaga kepercayaannya.",
        "Your data deserves care."
      )}
      className="landing-section landing-security-section"
    >
      <LandingReveal className="landing-container landing-security">
        <Mascot pose="security" size={170} decorative />
        <div>
          <h2 className="landing-section-title">
            {t(
              "Titip data, tetap kamu yang pegang kendali.",
              "Your data. Your call."
            )}
          </h2>
          <ul className="landing-safeguards">
            <li>
              <LockKeyholeIcon size={17} aria-hidden="true" />
              {t("Terenkripsi saat tersimpan", "Encrypted at rest")}
            </li>
            <li>
              <ShieldCheckIcon size={17} aria-hidden="true" />
              {t(
                "Tidak dijual atau untuk melatih AI",
                "Not sold or used to train AI"
              )}
            </li>
            <li>
              <DownloadIcon size={17} aria-hidden="true" />
              {t(
                "Bisa unduh data & hapus akun",
                "Export data & delete your account"
              )}
            </li>
          </ul>
          <p className="landing-privacy-note">
            {t(
              "Satsy dan penyedia AI memproses pesan untuk membantumu. Isi data tidak terenkripsi ujung ke ujung.",
              "Satsy and AI providers process messages to help you. Content is not end-to-end encrypted."
            )}
          </p>
          <Link href={ROUTES.privacyPolicy} className="landing-text-link">
            {t("Baca kebijakan privasi", "Read our privacy policy")}
            <ArrowUpRightIcon size={16} aria-hidden="true" />
          </Link>
        </div>
      </LandingReveal>
    </section>
  )
}
