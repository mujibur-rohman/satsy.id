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
import { useI18n } from "@/components/locale-provider"

const SUBPROCESSORS = [
  [
    "OpenAI",
    "Pemrosesan bahasa dan pemahaman isi",
    "Language processing and content understanding",
  ],
  [
    "AWS S3",
    "Penyimpanan lampiran terenkripsi",
    "Encrypted attachment storage",
  ],
  ["Google", "Autentikasi akun", "Account authentication"],
  [
    "Telegram & WhatsApp",
    "Pengiriman dan penerimaan pesan",
    "Message delivery and reception",
  ],
  ["Tripay", "Pemrosesan pembayaran QRIS", "QRIS payment processing"],
] as const

export function DataPrivacyView() {
  const { isEnglish, t } = useI18n()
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
          title={t("Ekspor data", "Export data")}
          description={t(
            "Ambil salinan data kapan saja. File dibuat khusus untuk akunmu saat tombol ditekan.",
            "Download a copy of your data at any time. The file is created for your account when requested."
          )}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <ExportOption
            icon={<FileJsonIcon />}
            title={t("Semua data", "All data")}
            description={t(
              "Profil, item, memori, pesan, lampiran, preferensi, dan pembayaran dalam JSON.",
              "Profile, items, memories, messages, attachments, preferences, and payments in JSON."
            )}
            action={t("Unduh JSON", "Download JSON")}
            busy={exportData.isPending && exportData.variables === "json"}
            disabled={exportData.isPending}
            onClick={() => exportData.mutate("json")}
          />
          <ExportOption
            icon={<FileSpreadsheetIcon />}
            title={t("Daftar item", "Item list")}
            description={t(
              "Tugas, pengingat, acara, dan kontak dalam CSV yang bisa dibuka di spreadsheet.",
              "Tasks, reminders, events, and contacts in a spreadsheet-ready CSV."
            )}
            action={t("Unduh CSV", "Download CSV")}
            busy={exportData.isPending && exportData.variables === "csv"}
            disabled={exportData.isPending}
            onClick={() => exportData.mutate("csv")}
          />
        </div>
      </section>

      <section className="grid gap-5 border-b border-border pb-10 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] md:gap-12">
        <SectionHeading
          icon={<DatabaseIcon />}
          title={t("Siapa yang memproses data", "Who processes your data")}
          description={t(
            "Layanan yang membantu Satsy menjalankan fitur inti.",
            "Services that help Satsy run its core features."
          )}
        />
        <dl className="divide-y divide-border rounded-xl border border-border bg-card px-4">
          {SUBPROCESSORS.map(([name, purpose, purposeEn]) => (
            <div
              key={name}
              className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-5"
            >
              <dt className="text-label text-foreground">{name}</dt>
              <dd className="text-caption text-muted-foreground">
                {t(purpose, purposeEn)}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="grid gap-5 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] md:gap-12">
        <SectionHeading
          icon={<LockKeyholeIcon />}
          title={t("Kontrol data", "Data controls")}
          description={t(
            "Data dikirim dengan koneksi terenkripsi dan lampiran disimpan terenkripsi.",
            "Data travels over encrypted connections and attachments are stored encrypted."
          )}
        />
        <div className="rounded-xl border border-destructive/30 bg-card p-5">
          <h3 className="font-heading text-h3 text-foreground">
            {t("Hapus akun", "Delete account")}
          </h3>
          <p className="mt-2 max-w-[58ch] text-sm text-muted-foreground">
            {t(
              "Semua item, memori, pesan, kanal tertaut, dan lampiran akan dihapus. Tindakan ini tidak bisa dibatalkan.",
              "All items, memories, messages, linked channels, and attachments will be deleted. This cannot be undone."
            )}
          </p>
          <Button
            variant="destructive"
            className="mt-5 min-h-12 w-full sm:w-auto"
            onClick={() => setWarningOpen(true)}
          >
            <Trash2Icon />
            {t("Hapus akun", "Delete account")}
          </Button>
        </div>
      </section>

      <AlertDialog open={warningOpen} onOpenChange={setWarningOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(
                "Kamu yakin ingin melanjutkan?",
                "Are you sure you want to continue?"
              )}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "Unduh ekspor terlebih dahulu jika masih membutuhkan salinan data.",
                "Download an export first if you still need a copy of your data."
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12">
              {t("Batal", "Cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="min-h-12"
              onClick={continueDeletion}
            >
              {t("Lanjutkan", "Continue")}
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
            <DialogTitle>
              {t("Konfirmasi penghapusan akun", "Confirm account deletion")}
            </DialogTitle>
            <DialogDescription>
              {t("Ketik", "Type")}{" "}
              <strong className="text-foreground">
                {isEnglish ? "DELETE ACCOUNT" : "HAPUS AKUN"}
              </strong>{" "}
              {t(
                "di bawah untuk menghapus data secara permanen.",
                "below to permanently delete your data."
              )}
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            placeholder={isEnglish ? "DELETE ACCOUNT" : "HAPUS AKUN"}
            autoComplete="off"
            aria-label={t(
              "Konfirmasi penghapusan akun",
              "Confirm account deletion"
            )}
          />
          <DialogFooter className="grid grid-cols-2 gap-2 sm:flex">
            <Button
              variant="outline"
              className="min-h-12"
              disabled={deleteAccount.isPending}
              onClick={() => setDeleteOpen(false)}
            >
              {t("Batal", "Cancel")}
            </Button>
            <Button
              variant="destructive"
              className="min-h-12"
              disabled={
                confirmation !==
                  (isEnglish ? "DELETE ACCOUNT" : "HAPUS AKUN") ||
                deleteAccount.isPending
              }
              onClick={() => deleteAccount.mutate()}
            >
              {deleteAccount.isPending ? <Spinner /> : <Trash2Icon />}
              {t("Hapus permanen", "Delete permanently")}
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
  const { t } = useI18n()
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
        {busy ? t("Menyiapkan…", "Preparing…") : action}
      </Button>
    </article>
  )
}
