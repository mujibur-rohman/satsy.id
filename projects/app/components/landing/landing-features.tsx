import {
  BellRingIcon,
  CalendarDaysIcon,
  ListTodoIcon,
  NotebookPenIcon,
  PaperclipIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react"

const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: BellRingIcon,
    title: "Pengingat",
    body: "“Ingetin bayar listrik tiap tanggal 5.” Sekali jalan, berulang, atau ditunda pas lagi sibuk.",
  },
  {
    icon: ListTodoIcon,
    title: "Tugas",
    body: "Semua yang menumpuk berkumpul di satu tempat, urut dari yang paling mendesak.",
  },
  {
    icon: CalendarDaysIcon,
    title: "Jadwal",
    body: "Acara harian plus brief pagi yang menyebut apa saja yang menunggu hari itu.",
  },
  {
    icon: NotebookPenIcon,
    title: "Catatan",
    body: "Ide dan hasil rapat masuk apa adanya. Carinya nanti pakai bahasa kamu sendiri.",
  },
  {
    icon: UsersIcon,
    title: "Kontak",
    body: "Nomor, email, dan siapa itu siapa — tinggal ditanya waktu dibutuhkan.",
  },
  {
    icon: PaperclipIcon,
    title: "Dokumen",
    body: "Foto struk, PDF kontrak, dan lampiran lain tersimpan rapi di brankas.",
  },
]

export function LandingFeatures() {
  return (
    <section
      id="yang-diurus"
      aria-labelledby="yang-diurus-judul"
      className="border-t border-border"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-6 py-12 sm:py-16">
        <div className="flex flex-col gap-3">
          <h2 id="yang-diurus-judul" className="text-h1 text-foreground">
            Yang bisa dititipin
          </h2>
          <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
            Satu asisten untuk enam hal yang biasanya tersebar di enam aplikasi.
          </p>
        </div>

        <ul className="grid gap-8 sm:grid-cols-2 sm:gap-x-12">
          {FEATURES.map(({ icon: Icon, title, body }) => (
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
          Datamu bisa diekspor kapan saja, dan akun bisa dihapus sampai bersih.
        </p>
      </div>
    </section>
  )
}
