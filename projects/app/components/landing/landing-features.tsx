import {
  BellRingIcon,
  CalendarDaysIcon,
  ListTodoIcon,
  NotebookPenIcon,
  PaperclipIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingFeatures({ locale }: { locale: SupportedLocale }) {
  const features: { icon: LucideIcon; title: string; body: string }[] = [
    {
      icon: BellRingIcon,
      title: translate(locale, "Pengingat", "Reminders"),
      body: translate(
        locale,
        "“Ingetin bayar listrik tiap tanggal 5.” Sekali jalan, berulang, atau ditunda pas lagi sibuk.",
        "“Remind me to pay the electricity bill on the 5th.” One-time, recurring, or snoozed when you're busy."
      ),
    },
    {
      icon: ListTodoIcon,
      title: translate(locale, "Tugas", "Tasks"),
      body: translate(
        locale,
        "Semua yang menumpuk berkumpul di satu tempat, urut dari yang paling mendesak.",
        "Everything on your plate, gathered in one place and ordered by urgency."
      ),
    },
    {
      icon: CalendarDaysIcon,
      title: translate(locale, "Jadwal", "Schedule"),
      body: translate(
        locale,
        "Simpan acara dan cek agenda harian langsung dari chat.",
        "Save events and check your daily agenda directly from chat."
      ),
    },
    {
      icon: NotebookPenIcon,
      title: translate(locale, "Catatan", "Notes"),
      body: translate(
        locale,
        "Ide dan hasil rapat masuk apa adanya. Carinya nanti pakai bahasa kamu sendiri.",
        "Capture ideas and meeting notes as they are. Find them later using your own words."
      ),
    },
    {
      icon: UsersIcon,
      title: translate(locale, "Kontak", "Contacts"),
      body: translate(
        locale,
        "Nomor, email, dan siapa itu siapa — tinggal ditanya waktu dibutuhkan.",
        "Numbers, emails, and who is who—just ask whenever you need them."
      ),
    },
    {
      icon: PaperclipIcon,
      title: translate(locale, "Dokumen", "Documents"),
      body: translate(
        locale,
        "Foto struk, PDF kontrak, dan lampiran lain tersimpan rapi di Manajemen File.",
        "Receipt photos, contract PDFs, and other attachments stay organized in your files."
      ),
    },
  ]

  return (
    <section
      id="yang-diurus"
      aria-labelledby="yang-diurus-judul"
      className="border-t border-border"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-6 py-12 sm:py-16">
        <div className="flex flex-col gap-3">
          <h2 id="yang-diurus-judul" className="text-h1 text-foreground">
            {translate(
              locale,
              "Hal kecil lainnya? Satsy juga inget.",
              "The little things? Satsy remembers those too."
            )}
          </h2>
          <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
            {translate(
              locale,
              "Satu asisten untuk enam hal yang biasanya tersebar di enam aplikasi.",
              "One assistant for six things that usually live across six different apps."
            )}
          </p>
        </div>

        <ul className="grid gap-8 sm:grid-cols-2 sm:gap-x-12">
          {features.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex items-start gap-4">
              <Icon
                className="mt-0.5 size-5 shrink-0 text-primary-text"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-1">
                <h3 className="text-h3 text-foreground">{title}</h3>
                <p className="max-w-[46ch] text-body text-pretty text-muted-foreground">
                  {body}
                </p>
              </div>
            </li>
          ))}
        </ul>

        <p className="text-caption text-muted-foreground">
          {translate(
            locale,
            "Datamu bisa diekspor kapan saja, dan akun bisa dihapus sampai bersih.",
            "Export your data at any time, or permanently delete your account."
          )}
        </p>
      </div>
    </section>
  )
}
