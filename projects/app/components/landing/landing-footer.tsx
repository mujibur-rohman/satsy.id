import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingFooter({ locale }: { locale: SupportedLocale }) {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-6 py-8">
        <p className="font-heading text-h3 text-foreground">Satsy</p>
        <p className="max-w-[60ch] text-caption text-muted-foreground">
          {translate(
            locale,
            "Asisten pribadi yang mengurus pengingat, tugas, jadwal, catatan, kontak, dan dokumen kamu lewat WhatsApp dan Telegram.",
            "A personal assistant that handles your reminders, tasks, schedule, notes, contacts, and documents through WhatsApp and Telegram."
          )}
        </p>
        <p className="text-caption text-muted-foreground" data-numeric>
          © 2026 Satsy
        </p>
      </div>
    </footer>
  )
}
