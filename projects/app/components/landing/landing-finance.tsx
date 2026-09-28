import {
  ArrowDownUpIcon,
  ChartNoAxesCombinedIcon,
  FileDownIcon,
  WalletIcon,
} from "lucide-react"

import { LandingFinanceReport } from "@/components/landing/landing-finance-report"
import { LandingChatExample } from "@/components/landing/landing-chat-example"
import { LandingDashboardFrame } from "@/components/landing/landing-dashboard-frame"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingFinance({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const features = [
    {
      icon: ArrowDownUpIcon,
      title: t("Catat transaksi", "Record transactions"),
      body: t(
        "Pemasukan dan pengeluaran lengkap dengan kategori serta sumber pembayaran. Cari dan koreksi saat perlu.",
        "Record income and expenses with categories and payment sources. Find and correct entries when needed."
      ),
    },
    {
      icon: WalletIcon,
      title: t("Atur anggaran", "Set budgets"),
      body: t(
        "Buat batas harian, mingguan, atau bulanan. Pantau pemakaian total maupun per kategori di setiap siklus.",
        "Set daily, weekly, or monthly limits. Track total spending or individual categories each cycle."
      ),
    },
    {
      icon: ChartNoAxesCombinedIcon,
      title: t("Pahami laporan", "Understand your reports"),
      body: t(
        "Lihat arus kas, kategori pengeluaran, dan sumber pembayaran. Pilih periode dan bandingkan dengan periode sebelumnya.",
        "See cash flow, spending categories, and payment sources. Choose a period and compare it with the previous one."
      ),
    },
    {
      icon: FileDownIcon,
      title: t("Bawa datanya", "Take your data with you"),
      body: t(
        "Unduh laporan dengan atau tanpa rincian transaksi. Ekspor riwayat sebagai CSV untuk diolah lagi.",
        "Download reports with or without transaction details. Export your history as CSV to work with it elsewhere."
      ),
    },
  ]

  return (
    <section
      id="keuangan"
      aria-labelledby="keuangan-judul"
      className="scroll-mt-24 border-t border-border"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-16">
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] md:gap-12">
          <div className="min-w-0">
            <p className="text-label text-primary-text">
              {t("02 / Keuangan personal", "02 / Personal finances")}
            </p>
            <h2
              id="keuangan-judul"
              className="mt-3 text-h1 text-balance text-foreground"
            >
              {t(
                "Dari catatan kecil, jadi gambaran keuanganmu.",
                "From small entries to your financial picture."
              )}
            </h2>
            <p className="mt-4 max-w-[54ch] text-body-lg text-pretty text-muted-foreground">
              {t(
                "Catat uang masuk dan keluar lewat chat. Lihat hasilnya dalam laporan, kenali pola belanja, dan pantau anggaran dari satu tempat.",
                "Log money coming in and going out through chat. See it in your reports, understand your spending, and track budgets in one place."
              )}
            </p>
          </div>
          <LandingChatExample
            locale={locale}
            message={t(
              "Catat makan siang 35 ribu, bayar pakai GoPay",
              "Record lunch for Rp35,000, paid with GoPay"
            )}
            reply={t(
              "Tercatat: makan siang Rp35.000 · Makanan · GoPay.",
              "Recorded: lunch Rp35,000 · Food · GoPay."
            )}
            outcome={t(
              "Transaksi masuk ke laporan",
              "Transaction appears in your report"
            )}
            followUp={{
              label: t("Saat ingin cek keuangan", "When you want an update"),
              message: t(
                "Pengeluaranku bulan ini berapa?",
                "How much have I spent this month?"
              ),
              reply: t(
                "Bulan ini Rp3.250.000 dari anggaran Rp4.000.000, sekitar 81% terpakai.",
                "Rp3,250,000 this month out of your Rp4,000,000 budget, about 81% used."
              ),
            }}
          />
        </div>
        <LandingDashboardFrame locale={locale} feature="finance">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-h3 text-foreground">
                {t("Keuangan", "Finance")}
              </h3>
              <p className="mt-1 text-caption text-muted-foreground">
                {t(
                  "Ringkasan, laporan, dan anggaran",
                  "Overview, reports, and budgets"
                )}
              </p>
            </div>
            <span className="rounded-full bg-secondary px-3 py-1 text-caption text-foreground">
              {t("September", "September")}
            </span>
          </div>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-y border-border py-3">
            <div>
              <p className="text-caption text-muted-foreground">
                {t(
                  "Transaksi terbaru · dari chat",
                  "Latest transaction · from chat"
                )}
              </p>
              <p className="mt-1 text-label text-foreground">
                {t("Makan siang · Makanan · GoPay", "Lunch · Food · GoPay")}
              </p>
            </div>
            <strong className="text-label text-primary-text" data-numeric>
              −Rp35.000
            </strong>
          </div>
          <LandingFinanceReport locale={locale} />
        </LandingDashboardFrame>
        <ul className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(({ icon: Icon, title, body }) => (
            <li key={title}>
              <Icon
                className="mb-3 size-5 text-primary-text"
                aria-hidden="true"
              />
              <h3 className="text-h3 text-foreground">{title}</h3>
              <p className="mt-2 text-body text-muted-foreground">{body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
