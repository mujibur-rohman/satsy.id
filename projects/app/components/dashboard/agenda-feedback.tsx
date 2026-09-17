import { Mascot } from "@/components/mascot"
import { Button } from "@/components/ui/button"
import {
  CompoundAlert,
  CompoundAlertTitle,
  CompoundAlertDescription,
} from "@/components/ui/compound-alert"
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { useI18n } from "@/components/locale-provider"

export function AgendaLoading() {
  const { t } = useI18n()
  return (
    <div role="status" className="flex flex-col gap-4 p-6">
      <span className="sr-only">{t("Memuat agenda", "Loading agenda")}</span>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-20 w-full rounded-xl" />
      ))}
    </div>
  )
}
export function AgendaError({ retry }: { retry: () => void }) {
  const { t } = useI18n()
  return (
    <CompoundAlert variant="destructive">
      <div>
        <CompoundAlertTitle>
          {t("Agenda belum bisa dimuat", "Agenda could not be loaded")}
        </CompoundAlertTitle>
        <CompoundAlertDescription>
          {t(
            "Periksa koneksi lalu coba lagi.",
            "Check your connection and try again."
          )}
          <Button variant="outlined" onClick={retry} className="mt-3 min-h-11">
            {t("Coba lagi", "Try again")}
          </Button>
        </CompoundAlertDescription>
      </div>
    </CompoundAlert>
  )
}
export function AgendaEmpty({
  filtered,
  onCreate,
}: {
  filtered?: boolean
  onCreate: () => void
}) {
  const { t } = useI18n()
  return (
    <Empty className="py-12">
      <EmptyHeader>
        <Mascot pose="sleeping" size={100} decorative className="mx-auto" />
        <EmptyTitle>
          {filtered
            ? t("Tidak ada pengingat yang cocok", "No matching reminders")
            : t("Ada ruang untuk bernapas", "Room to breathe")}
        </EmptyTitle>
        <EmptyDescription>
          {filtered
            ? t(
                "Coba kata kunci atau filter lain.",
                "Try another keyword or filter."
              )
            : t(
                "Belum ada yang perlu dikerjakan di sini. Tambahkan pengingat untuk hal berikutnya.",
                "Nothing needs your attention here. Add a reminder for what comes next."
              )}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outlined" onClick={onCreate} className="min-h-11">
          {t("Tambah pengingat", "Add reminder")}
        </Button>
      </EmptyContent>
    </Empty>
  )
}
