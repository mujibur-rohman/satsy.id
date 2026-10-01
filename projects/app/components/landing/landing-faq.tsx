import { PlusIcon } from "lucide-react"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingFaq({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const questions = [
    [
      t("Satsy itu apa?", "What is Satsy?"),
      t(
        "Satsy adalah asisten AI personal lewat WhatsApp dan Telegram. Kamu bisa mengatur pengingat, keuangan, acara, tugas, file, dan catatan lewat percakapan sehari-hari.",
        "Satsy is a personal AI assistant on WhatsApp and Telegram. Manage reminders, finances, events, tasks, files, and notes through everyday conversation."
      ),
    ],
    [
      t("Harus install aplikasi baru?", "Do I need to install another app?"),
      t(
        "Tidak. Saat Satsy diluncurkan, kamu cukup masuk dengan akun Google dan menghubungkan WhatsApp atau Telegram. Dashboard web akan tersedia untuk melihat dan mengelola data yang kamu simpan.",
        "No. When Satsy launches, sign in with Google and connect WhatsApp or Telegram. The web dashboard will let you view and manage your saved data."
      ),
    ],
    [
      t(
        "Bisa minta file atau foto yang pernah disimpan?",
        "Can I retrieve a saved file or photo?"
      ),
      t(
        "Kamu bisa mencari file dan foto yang sudah dititipkan ke Satsy. Sebutkan nama atau konteksnya, misalnya proposal kemarin. File juga bisa dikelola dari dashboard; penyimpanan lampiran mengikuti paketmu.",
        "You can search for files and photos saved with Satsy. Mention the name or context, such as yesterday's proposal. You can also manage files in the dashboard; attachment storage depends on your plan."
      ),
    ],
    [
      t(
        "Bisa sinkron dengan Google Calendar?",
        "Can I sync with Google Calendar?"
      ),
      t(
        "Bisa. Hubungkan akun Google Calendar dari pengaturan untuk menyinkronkan agenda. Untuk membuat dan mengubah acara di Google Calendar lewat Satsy, aktifkan izin mengelola acara saat menghubungkan akun.",
        "Yes. Connect Google Calendar in settings to sync your agenda. To create and edit Google Calendar events through Satsy, enable event management permission when connecting your account."
      ),
    ],
    [
      t("Apa yang bisa dicatat di keuangan?", "What can I track in finances?"),
      t(
        "Catat pemasukan dan pengeluaran beserta kategori lewat chat atau dashboard. Kamu juga bisa mengatur anggaran, melihat laporan, dan mengekspor riwayat transaksi.",
        "Record income and expenses with categories through chat or the dashboard. You can also set budgets, view reports, and export your transaction history."
      ),
    ],
    [
      t("Bagaimana mencari catatan lama?", "How do I find an old note?"),
      t(
        "Tanyakan ke Satsy berdasarkan isi atau konteks catatan, misalnya ide promosi kedai kopi yang pernah kamu simpan. Catatan juga bisa dicari, dikelompokkan dengan tag, dan diedit dari dashboard.",
        "Ask Satsy using the content or context of the note, such as coffee shop promotion ideas you saved. You can also search, organize with tags, and edit notes in the dashboard."
      ),
    ],
    [
      t("Apakah Satsy gratis?", "Is Satsy free?"),
      t(
        "Ada paket Gratis untuk mulai mencoba dengan 20 energy sebulan. Small, Pro, dan Max memberi lebih banyak energy, penyimpanan, dan WhatsApp. Lihat bagian Paket untuk harganya.",
        "There is a Free plan to get started, with 20 energy a month. Small, Pro, and Max give you more energy, more storage, and WhatsApp. See Plans for pricing."
      ),
    ],
    [
      t("Apa itu energy?", "What is energy?"),
      t(
        "Energy adalah jatah bulanan Satsy. Setiap pesan yang dibalas memakai 1 energy, entah kamu mengetik, mengirim voice note, atau mengirim file. Pengingat yang berbunyi dan semua yang kamu atur di dashboard tidak memakai energy. Energy terisi lagi tiap bulan, di tanggal yang sama dengan tanggal paketmu dimulai — untuk paket Gratis, tanggal kamu daftar.",
        "Energy is Satsy's monthly allowance. Every message Satsy answers uses 1 energy, whether you type, send a voice note, or send a file. Reminders going off and anything you do in the dashboard cost no energy. Energy refills every month on the day your plan period started — for Free, the day you signed up."
      ),
    ],
    [
      t(
        "Apakah data saya dipakai untuk melatih AI?",
        "Is my data used to train AI?"
      ),
      t(
        "Sesuai kebijakan privasi, Satsy tidak memakai datamu untuk melatih model AI. Untuk menjawab permintaan, pesan dan konten yang relevan tetap diproses oleh penyedia AI. Isi data tidak terenkripsi ujung ke ujung.",
        "Under our privacy policy, Satsy does not use your data to train AI models. Relevant messages and content are still processed by AI providers to answer your requests. Content is not end-to-end encrypted."
      ),
    ],
    [
      t(
        "Bisa mengunduh data dan menghapus akun?",
        "Can I export my data and delete my account?"
      ),
      t(
        "Bisa, dari menu Data & privasi di dashboard. Kamu dapat mengunduh salinan data dan menghapus akun. Ketentuan penyimpanan data, termasuk catatan transaksi yang wajib disimpan, dijelaskan di kebijakan privasi.",
        "Yes, from Data & privacy in the dashboard. You can download a copy of your data and delete your account. Retention rules, including required transaction records, are explained in our privacy policy."
      ),
    ],
  ]
  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className="scroll-mt-24 border-t border-border"
    >
      <div className="mx-auto max-w-5xl px-6 py-16">
        <h2 id="faq-title" className="text-h1">
          {t(
            "Masih ada yang bikin penasaran?",
            "Still curious about something?"
          )}
        </h2>
        <p className="mt-4 text-body-lg text-muted-foreground">
          {t(
            "Jawaban untuk pertanyaan yang sering ditanyakan.",
            "Answers to frequently asked questions."
          )}
        </p>
        <div className="mt-8 max-w-3xl divide-y divide-border">
          {questions.map(([question, answer]) => (
            <details key={question} name="landing-faq" className="group">
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 py-4 text-body-lg font-medium [&::-webkit-details-marker]:hidden">
                {question}
                <PlusIcon
                  aria-hidden="true"
                  className="size-5 shrink-0 text-primary-text transition-transform duration-200 group-open:rotate-45 motion-reduce:transition-none"
                />
              </summary>
              <p className="max-w-[65ch] pb-6 text-body text-muted-foreground">
                {answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
