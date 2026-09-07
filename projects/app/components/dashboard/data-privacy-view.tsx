"use client"

import { useState } from "react"
import {
  DatabaseIcon,
  DownloadIcon,
  FileJsonIcon,
  FileSpreadsheetIcon,
  LockKeyholeIcon,
  Trash2Icon,
} from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { useDataExport, useDeleteAccount } from "@/hooks/use-data-privacy"

const SUBPROCESSORS = [
  ["OpenAI", "Pemrosesan bahasa dan pemahaman isi"],
  ["AWS S3", "Penyimpanan lampiran terenkripsi"],
  ["Google", "Autentikasi akun"],
  ["Telegram & WhatsApp", "Pengiriman dan penerimaan pesan"],
  ["Tripay", "Pemrosesan pembayaran QRIS"],
] as const

export function DataPrivacyView() {
  const exportData = useDataExport()
  const deleteAccount = useDeleteAccount()
  const [warningOpen, setWarningOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [confirmation, setConfirmation] = useState("")

  function continueDeletion() {
    setWarningOpen(false)
    setConfirmation("")
    setDeleteOpen(true)
  }

  return (
    <div className="flex max-w-4xl flex-col gap-10">
      <section className="grid gap-5 border-b border-border pb-10 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] md:gap-12">
        <SectionHeading
          icon={<DownloadIcon />}
          title="Ekspor data"
          description="Ambil salinan data kapan saja. File dibuat khusus untuk akunmu saat tombol ditekan."
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <ExportOption
            icon={<FileJsonIcon />}
            title="Semua data"
            description="Profil, item, memori, pesan, lampiran, preferensi, dan pembayaran dalam JSON."
            action="Unduh JSON"
            busy={exportData.isPending && exportData.variables === "json"}
            disabled={exportData.isPending}
            onClick={() => exportData.mutate("json")}
          />
          <ExportOption
            icon={<FileSpreadsheetIcon />}
            title="Daftar item"
            description="Tugas, pengingat, acara, dan kontak dalam CSV yang bisa dibuka di spreadsheet."
            action="Unduh CSV"
            busy={exportData.isPending && exportData.variables === "csv"}
            disabled={exportData.isPending}
            onClick={() => exportData.mutate("csv")}
          />
        </div>
      </section>

      <section className="grid gap-5 border-b border-border pb-10 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] md:gap-12">
        <SectionHeading
          icon={<DatabaseIcon />}
          title="Siapa yang memproses data"
          description="Layanan yang membantu Satsy menjalankan fitur inti."
        />
        <dl className="divide-y divide-border rounded-xl border border-border bg-card px-4">
          {SUBPROCESSORS.map(([name, purpose]) => (
            <div
              key={name}
              className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-5"
            >
              <dt className="text-label text-foreground">{name}</dt>
              <dd className="text-caption text-muted-foreground">{purpose}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="grid gap-5 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] md:gap-12">
        <SectionHeading
          icon={<LockKeyholeIcon />}
          title="Kontrol data"
          description="Data dikirim dengan koneksi terenkripsi dan lampiran disimpan terenkripsi."
        />
        <div className="rounded-xl border border-destructive/30 bg-card p-5">
          <h3 className="font-heading text-h3 text-foreground">Hapus akun</h3>
          <p className="mt-2 max-w-[58ch] text-sm text-muted-foreground">
            Semua item, memori, pesan, kanal tertaut, dan lampiran akan dihapus.
            Tindakan ini tidak bisa dibatalkan.
          </p>
          <Button
            variant="destructive"
            className="mt-5 min-h-12 w-full sm:w-auto"
            onClick={() => setWarningOpen(true)}
          >
            <Trash2Icon />
            Hapus akun
          </Button>
        </div>
      </section>

      <AlertDialog open={warningOpen} onOpenChange={setWarningOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kamu yakin ingin melanjutkan?</AlertDialogTitle>
            <AlertDialogDescription>
              Unduh ekspor terlebih dahulu jika masih membutuhkan salinan data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12">Batal</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="min-h-12"
              onClick={continueDeletion}
            >
              Lanjutkan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!deleteAccount.isPending) setDeleteOpen(open)
        }}
      >
        <DialogContent showCloseButton={false} className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Konfirmasi penghapusan akun</DialogTitle>
            <DialogDescription>
              Ketik <strong className="text-foreground">HAPUS AKUN</strong> di
              bawah untuk menghapus data secara permanen.
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            placeholder="HAPUS AKUN"
            autoComplete="off"
            aria-label="Konfirmasi penghapusan akun"
          />
          <DialogFooter className="grid grid-cols-2 gap-2 sm:flex">
            <Button
              variant="outline"
              className="min-h-12"
              disabled={deleteAccount.isPending}
              onClick={() => setDeleteOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              className="min-h-12"
              disabled={
                confirmation !== "HAPUS AKUN" || deleteAccount.isPending
              }
              onClick={() => deleteAccount.mutate()}
            >
              {deleteAccount.isPending ? <Spinner /> : <Trash2Icon />}
              Hapus permanen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function SectionHeading({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode
  title: string
  description: string
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary-text [&_svg]:size-4">
        {icon}
      </span>
      <div>
        <h2 className="font-heading text-h3 text-foreground">{title}</h2>
        <p className="mt-1 text-caption text-muted-foreground">{description}</p>
      </div>
    </div>
  )
}

function ExportOption({
  icon,
  title,
  description,
  action,
  busy,
  disabled,
  onClick,
}: {
  icon: React.ReactNode
  title: string
  description: string
  action: string
  busy: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <article className="flex min-h-52 flex-col rounded-xl border border-border bg-card p-5">
      <span className="flex size-10 items-center justify-center rounded-lg bg-muted text-primary-text [&_svg]:size-5">
        {icon}
      </span>
      <h3 className="mt-4 font-heading text-h3 text-foreground">{title}</h3>
      <p className="mt-1 flex-1 text-caption text-muted-foreground">
        {description}
      </p>
      <Button
        variant="outline"
        className="mt-5 min-h-12 w-full"
        disabled={disabled}
        onClick={onClick}
      >
        {busy ? <Spinner /> : <DownloadIcon />}
        {busy ? "Menyiapkan…" : action}
      </Button>
    </article>
  )
}
