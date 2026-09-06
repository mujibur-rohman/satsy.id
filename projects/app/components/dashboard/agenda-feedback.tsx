import { Mascot } from "@/components/mascot"
import { Button } from "@/components/ui/button"
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert"
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"

export function AgendaLoading() {
  return (
    <div role="status" className="flex flex-col gap-4 p-6">
      <span className="sr-only">Memuat agenda</span>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-20 w-full rounded-xl" />
      ))}
    </div>
  )
}
export function AgendaError({ retry }: { retry: () => void }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>Agenda belum bisa dimuat</AlertTitle>
      <AlertDescription>
        Periksa koneksi lalu coba lagi.
        <Button variant="outline" onClick={retry} className="mt-3 min-h-11">
          Coba lagi
        </Button>
      </AlertDescription>
    </Alert>
  )
}
export function AgendaEmpty({
  filtered,
  onCreate,
}: {
  filtered?: boolean
  onCreate: () => void
}) {
  return (
    <Empty className="py-12">
      <EmptyHeader>
        <Mascot pose="sleeping" size={100} decorative className="mx-auto" />
        <EmptyTitle>
          {filtered
            ? "Tidak ada pengingat yang cocok"
            : "Ada ruang untuk bernapas"}
        </EmptyTitle>
        <EmptyDescription>
          {filtered
            ? "Coba kata kunci atau filter lain."
            : "Belum ada yang perlu dikerjakan di sini. Tambahkan pengingat untuk hal berikutnya."}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" onClick={onCreate} className="min-h-11">
          Tambah pengingat
        </Button>
      </EmptyContent>
    </Empty>
  )
}
