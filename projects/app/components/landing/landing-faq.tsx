import { PlusIcon } from "lucide-react"
import { translate, type SupportedLocale } from "@/lib/i18n"
import { LandingReveal } from "@/components/landing/landing-reveal"

export function LandingFaq({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const questions = [
    [
      t("Satsy itu apa, sih?", "What exactly is Satsy?"),
      t(
        "Asisten AI pribadi di WhatsApp dan Telegram. Cukup chat untuk mengatur pengingat, uang, acara, tugas, file, dan catatan. Semuanya bisa kamu kelola juga lewat dashboard web.",
        "Your personal AI assistant on WhatsApp and Telegram. Chat to manage reminders, money, events, tasks, files, and notes. You can manage everything in the web dashboard, too."
      ),
    ],
    [
      t("Perlu install aplikasi baru?", "Do I need another app?"),
      t(
        "Nggak. Daftar dengan Google untuk memakai dashboard. Hubungkan Telegram atau WhatsApp dan sediakan energy untuk memakai asisten AI lewat chat.",
        "No. Sign up with Google to use the dashboard. Connect Telegram or WhatsApp and add energy to use the AI chat assistant."
      ),
    ],
    [
      t("Beneran bisa gratis?", "Can I really use it for free?"),
      t(
        "Iya. Dashboard dan pengingat lewat Telegram bisa dipakai gratis, dengan penyimpanan 50 MB. Paket Gratis mendapat 0 energy bulanan; beli energy tambahan atau berlangganan untuk memakai asisten AI. WhatsApp tersedia mulai Small seharga Rp15.000 per bulan.",
        "Yes. The dashboard and Telegram reminders are free, with 50 MB storage. Free includes 0 monthly energy; top up or subscribe to use the AI assistant. WhatsApp starts with Small at Rp15,000 per month."
      ),
    ],
    [
      t("Energy itu apa?", "What is energy?"),
      t(
        "1 pesan yang dibalas = 1 energy, termasuk voice note dan file. Pengingat yang berbunyi dan aktivitas dashboard tidak memakai energy. Jatah paket berbayar terisi ulang tiap bulan di tanggal siklus paketmu. Paket Gratis tidak mendapat jatah energy bulanan.",
        "Each answered message uses 1 energy, including voice notes and files. Reminder notifications and dashboard activities use no energy. Paid plans refill monthly on the plan's cycle day. Free has no monthly energy allowance."
      ),
    ],
    [
      t("Dataku aman? Bisa dihapus?", "What about my data? Can I delete it?"),
      t(
        "Data terenkripsi saat tersimpan, tidak dijual, dan tidak dipakai melatih AI. Pesan relevan diproses bersama penyedia AI, jadi isi data tidak terenkripsi ujung ke ujung. Unduh data atau hapus akun lewat Data & privasi di dashboard; aturan retensi ada di kebijakan privasi.",
        "Stored data is encrypted, never sold, and not used to train AI. Relevant messages are processed with AI providers, so content is not end-to-end encrypted. Export data or delete your account from Data & privacy in the dashboard; see the privacy policy for retention rules."
      ),
    ],
  ]
  return (
    <section id="faq" aria-labelledby="faq-title" className="landing-section">
      <LandingReveal className="landing-container landing-faq">
        <div>
          <h2 id="faq-title" className="landing-section-title">
            {t(
              "Masih ada yang bikin penasaran?",
              "Still curious about something?"
            )}
          </h2>
          <p className="landing-section-intro">
            {t(
              "Kenalan sedikit lagi sebelum mulai.",
              "A little more to know before you start."
            )}
          </p>
        </div>
        <div className="landing-questions">
          {questions.map(([question, answer]) => (
            <details key={question} name="landing-faq" className="group">
              <summary>
                {question}
                <PlusIcon size={20} aria-hidden="true" />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </LandingReveal>
    </section>
  )
}
