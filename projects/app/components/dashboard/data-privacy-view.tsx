"use client"

import { useState } from "react"
import Link from "next/link"
import type { LucideIcon } from "lucide-react"
import {
  BotIcon,
  Clock3Icon,
  DatabaseIcon,
  DownloadIcon,
  FileJsonIcon,
  FileSpreadsheetIcon,
  KeyRoundIcon,
  Link2Icon,
  LockKeyholeIcon,
  ServerIcon,
  ShieldCheckIcon,
  Trash2Icon,
  UserRoundCheckIcon,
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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { useI18n } from "@/components/locale-provider"
import { useDataExport, useDeleteAccount } from "@/hooks/use-data-privacy"
import { ROUTES } from "@/lib/routes"

const SUBPROCESSORS = [
  {
    name: "OpenAI",
    category: ["Pemrosesan AI", "AI processing"],
    purpose: [
      "Memahami pesan serta bagian dokumen yang relevan untuk menjalankan permintaanmu.",
      "Understands messages and relevant document excerpts to fulfill your requests.",
    ],
    data: [
      "Pesan, potongan dokumen, dan memori relevan",
      "Messages, document excerpts, and relevant memories",
    ],
  },
  {
    name: "AWS S3",
    category: ["Penyimpanan", "Storage"],
    purpose: [
      "Menyimpan lampiran di bucket privat dengan enkripsi saat tersimpan.",
      "Stores attachments in a private bucket with encryption at rest.",
    ],
    data: [
      "Lampiran dan metadata teknis",
      "Attachments and technical metadata",
    ],
  },
  {
    name: "Google",
    category: ["Autentikasi", "Authentication"],
    purpose: [
      "Memverifikasi identitas saat kamu masuk dengan akun Google.",
      "Verifies your identity when you sign in with a Google account.",
    ],
    data: [
      "Nama, email, dan identitas akun",
      "Name, email, and account identity",
    ],
  },
  {
    name: "Telegram & WhatsApp",
    category: ["Kanal pesan", "Messaging channels"],
    purpose: [
      "Mengirim dan menerima pesan yang kamu tujukan kepada Satsy.",
      "Sends and receives messages that you direct to Satsy.",
    ],
    data: [
      "Identitas kanal, pesan, dan lampiran",
      "Channel identity, messages, and attachments",
    ],
  },
] as const

const RETENTION_ITEMS = [
  {
    title: ["Data akun aktif", "Active account data"],
    value: ["Selama akun digunakan", "While the account is in use"],
    detail: [
      "Item, memori, preferensi, dan data akun tetap tersedia sampai kamu menghapusnya atau menghapus akun.",
      "Items, memories, preferences, and account data remain available until you delete them or your account.",
    ],
  },
  {
    title: ["Lampiran paket berbayar", "Paid-plan attachments"],
    value: ["Selama paket aktif", "While the plan is active"],
    detail: [
      "Saat paket turun ke Gratis, file lama masih dapat diunduh selama 7 hari sebelum dihapus permanen.",
      "After moving to Free, existing files remain downloadable for 7 days before permanent deletion.",
    ],
  },
  {
    title: ["Tautan berbagi", "Share links"],
    value: ["Sampai dicabut", "Until revoked"],
    detail: [
      "Tautan berbagi belum kedaluwarsa otomatis. Siapa pun yang memilikinya dapat mengakses file sampai kamu mencabut tautan.",
      "Share links do not expire automatically. Anyone with the link can access the file until you revoke it.",
    ],
  },
  {
    title: ["Tautan unduhan", "Download links"],
    value: ["5 menit", "5 minutes"],
    detail: [
      "URL penyimpanan bertanda tangan dibuat saat tombol unduh ditekan dan akan kedaluwarsa otomatis.",
      "A signed storage URL is created when download is pressed and expires automatically.",
    ],
  },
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
    <div className="flex w-full max-w-5xl flex-col gap-12 pb-6 sm:gap-14 lg:gap-16">
      <Card className="overflow-hidden">
        <CardHeader className="gap-3 sm:px-6">
          <div className="flex size-11 items-center justify-center rounded-xl bg-accent text-primary-text">
            <ShieldCheckIcon className="size-5" aria-hidden="true" />
          </div>
          <div className="flex max-w-2xl flex-col gap-1">
            <CardTitle className="text-h2">
              {t("Kamu tetap memegang kendali", "You stay in control")}
            </CardTitle>
            <CardDescription className="text-body">
              {t(
                "Data dipakai untuk menjalankan fitur yang kamu minta. Kamu dapat mengunduh salinannya atau menghapus akun kapan saja.",
                "Your data is used to provide the features you request. You can download a copy or delete your account at any time."
              )}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-3 sm:px-6">
          <TrustFact
            icon={LockKeyholeIcon}
            title={t("Terenkripsi", "Encrypted")}
            detail={t("Saat dikirim dan disimpan", "In transit and at rest")}
          />
          <TrustFact
            icon={UserRoundCheckIcon}
            title={t("Milikmu", "Yours")}
            detail={t("Dapat diekspor kapan saja", "Exportable at any time")}
          />
          <TrustFact
            icon={Trash2Icon}
            title={t("Dapat dihapus", "Deletable")}
            detail={t("Termasuk file tersimpan", "Including stored files")}
          />
        </CardContent>
      </Card>

      <PrivacySection
        icon={BotIcon}
        title={t("Cara Satsy memproses data", "How Satsy processes data")}
        description={t(
          "Informasi berikut menjelaskan apa yang perlu dibaca sistem agar fitur dapat bekerja.",
          "The following explains what the system needs to read for its features to work."
        )}
      >
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(17rem,0.85fr)]">
          <Card>
            <CardHeader>
              <CardTitle>
                {t("Pemrosesan dengan AI", "AI processing")}
              </CardTitle>
              <CardDescription>
                {t(
                  "Pesan, potongan dokumen, dan memori yang relevan dapat dikirim ke penyedia AI untuk menjawab permintaanmu.",
                  "Messages, document excerpts, and relevant memories may be sent to an AI provider to answer your request."
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <InfoLine
                icon={DatabaseIcon}
                text={t(
                  "Data pengguna tidak digunakan Satsy untuk melatih model AI.",
                  "Satsy does not use user data to train AI models."
                )}
              />
              <InfoLine
                icon={KeyRoundIcon}
                text={t(
                  "Isi data tidak terenkripsi ujung ke ujung karena sistem perlu membacanya untuk menjalankan permintaan.",
                  "Content is not end-to-end encrypted because the system needs to read it to fulfill requests."
                )}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                {t("Tautan berbagi file", "File share links")}
              </CardTitle>
              <CardDescription>
                {t(
                  "Tautan adalah izin akses. Bagikan hanya kepada orang yang kamu percaya.",
                  "A link grants access. Only share it with people you trust."
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <InfoLine
                icon={Link2Icon}
                text={t(
                  "Tautan berbagi aktif sampai dicabut dan belum memiliki kedaluwarsa otomatis.",
                  "Share links remain active until revoked and do not yet expire automatically."
                )}
              />
              <InfoLine
                icon={Clock3Icon}
                text={t(
                  "URL unduhan penyimpanan kedaluwarsa dalam 5 menit.",
                  "The storage download URL expires in 5 minutes."
                )}
              />
            </CardContent>
            <CardFooter>
              <Button
                variant="outline"
                className="w-full sm:w-auto"
                nativeButton={false}
                render={<Link href={ROUTES.files} />}
              >
                <Link2Icon data-icon="inline-start" />
                {t("Kelola tautan file", "Manage file links")}
              </Button>
            </CardFooter>
          </Card>
        </div>
      </PrivacySection>

      <PrivacySection
        icon={ServerIcon}
        title={t("Layanan yang memproses data", "Services that process data")}
        description={t(
          "Satsy menggunakan penyedia berikut untuk menjalankan AI, penyimpanan, login, pesan, dan pembayaran.",
          "Satsy uses the following providers for AI, storage, sign-in, messaging, and payments."
        )}
      >
        <Card>
          <CardContent className="px-0">
            <div className="flex flex-col">
              {SUBPROCESSORS.map((processor, index) => (
                <div key={processor.name}>
                  {index > 0 ? <Separator /> : null}
                  <article className="grid gap-3 px-4 py-5 sm:px-5 lg:grid-cols-[minmax(9rem,0.55fr)_minmax(0,1.45fr)] lg:gap-8">
                    <div className="flex min-w-0 items-start justify-between gap-3 lg:flex-col lg:justify-start">
                      <h3 className="font-heading text-base font-medium text-foreground">
                        {processor.name}
                      </h3>
                      <Badge variant="secondary">
                        {processor.category[isEnglish ? 1 : 0]}
                      </Badge>
                    </div>
                    <div className="flex min-w-0 flex-col gap-2">
                      <p className="text-sm leading-relaxed text-foreground">
                        {processor.purpose[isEnglish ? 1 : 0]}
                      </p>
                      <p className="text-caption text-muted-foreground">
                        <span className="font-medium text-foreground">
                          {t("Data yang diproses:", "Data processed:")}
                        </span>{" "}
                        {processor.data[isEnglish ? 1 : 0]}
                      </p>
                    </div>
                  </article>
                </div>
              ))}
            </div>
          </CardContent>
          <CardFooter className="items-start gap-2 text-caption text-muted-foreground">
            <ServerIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              {t(
                "Sebagian layanan dapat memproses data di luar Indonesia, mengikuti lokasi infrastruktur masing-masing penyedia.",
                "Some services may process data outside Indonesia, depending on each provider's infrastructure location."
              )}
            </p>
          </CardFooter>
        </Card>
      </PrivacySection>

      <PrivacySection
        icon={Clock3Icon}
        title={t("Penyimpanan dan retensi", "Storage and retention")}
        description={t(
          "Tidak semua data disimpan dengan durasi yang sama.",
          "Not all data is stored for the same amount of time."
        )}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {RETENTION_ITEMS.map((item) => (
            <Card key={item.title[0]}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>{item.title[isEnglish ? 1 : 0]}</CardTitle>
                  <Badge variant="outline">
                    {item.value[isEnglish ? 1 : 0]}
                  </Badge>
                </div>
                <CardDescription>
                  {item.detail[isEnglish ? 1 : 0]}
                </CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </PrivacySection>

      <PrivacySection
        icon={DownloadIcon}
        title={t("Ekspor data", "Export data")}
        description={t(
          "Ambil salinan data kapan saja. File dibuat khusus untuk akunmu saat tombol ditekan.",
          "Download a copy of your data at any time. The file is created for your account when requested."
        )}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <ExportOption
            icon={FileJsonIcon}
            title={t("Semua data", "All data")}
            description={t(
              "Profil, item, memori, pesan, preferensi, pembayaran, serta metadata folder dan lampiran dalam JSON. Berkas lampiran asli tidak disertakan.",
              "Profile, items, memories, messages, preferences, payments, plus folder and attachment metadata in JSON. Original attachment files are not included."
            )}
            action={t("Unduh JSON", "Download JSON")}
            busy={exportData.isPending && exportData.variables === "json"}
            disabled={exportData.isPending}
            onClick={() => exportData.mutate("json")}
          />
          <ExportOption
            icon={FileSpreadsheetIcon}
            title={t("Daftar item", "Item list")}
            description={t(
              "Tugas, pengingat, acara, dan kontak dalam CSV yang siap dibuka di spreadsheet.",
              "Tasks, reminders, events, and contacts in a spreadsheet-ready CSV."
            )}
            action={t("Unduh CSV", "Download CSV")}
            busy={exportData.isPending && exportData.variables === "csv"}
            disabled={exportData.isPending}
            onClick={() => exportData.mutate("csv")}
          />
        </div>
      </PrivacySection>

      <PrivacySection
        icon={Trash2Icon}
        title={t("Hapus akun", "Delete account")}
        description={t(
          "Tindakan ini menghapus data akun dan tidak dapat dibatalkan.",
          "This action deletes your account data and cannot be undone."
        )}
      >
        <Card>
          <CardHeader>
            <CardTitle>
              {t("Penghapusan permanen", "Permanent deletion")}
            </CardTitle>
            <CardDescription>
              {t(
                "Semua item, memori, pesan, kanal tertaut, dan lampiran akan dihapus. Unduh ekspor terlebih dahulu jika kamu masih membutuhkan salinannya.",
                "All items, memories, messages, linked channels, and attachments will be deleted. Download an export first if you still need a copy."
              )}
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button
              variant="destructive"
              className="w-full sm:w-auto"
              onClick={() => setWarningOpen(true)}
            >
              <Trash2Icon data-icon="inline-start" />
              {t("Hapus akun", "Delete account")}
            </Button>
          </CardFooter>
        </Card>
      </PrivacySection>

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
            <AlertDialogCancel className="min-h-11">
              {t("Batal", "Cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="min-h-11"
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
          <DialogFooter className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:flex">
            <Button
              variant="outline"
              className="min-h-11"
              disabled={deleteAccount.isPending}
              onClick={() => setDeleteOpen(false)}
            >
              {t("Batal", "Cancel")}
            </Button>
            <Button
              variant="destructive"
              className="min-h-11"
              disabled={
                confirmation !==
                  (isEnglish ? "DELETE ACCOUNT" : "HAPUS AKUN") ||
                deleteAccount.isPending
              }
              onClick={() => deleteAccount.mutate()}
            >
              {deleteAccount.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Trash2Icon data-icon="inline-start" />
              )}
              {t("Hapus permanen", "Delete permanently")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function PrivacySection({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <section className="grid gap-5 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:gap-10">
      <div className="flex items-start gap-3 lg:flex-col">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary-text">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-heading text-h3 text-foreground">{title}</h2>
          <p className="max-w-[42ch] text-caption text-pretty text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

function TrustFact({
  icon: Icon,
  title,
  detail,
}: {
  icon: LucideIcon
  title: string
  detail: string
}) {
  return (
    <div className="flex items-start gap-3">
      <Icon
        className="mt-0.5 size-4 shrink-0 text-primary-text"
        aria-hidden="true"
      />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="text-caption text-muted-foreground">{detail}</p>
      </div>
    </div>
  )
}

function InfoLine({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground">
      <Icon
        className="mt-0.5 size-4 shrink-0 text-primary-text"
        aria-hidden="true"
      />
      <p>{text}</p>
    </div>
  )
}

function ExportOption({
  icon: Icon,
  title,
  description,
  action,
  busy,
  disabled,
  onClick,
}: {
  icon: LucideIcon
  title: string
  description: string
  action: string
  busy: boolean
  disabled: boolean
  onClick: () => void
}) {
  const { t } = useI18n()

  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex size-10 items-center justify-center rounded-xl bg-accent text-primary-text">
          <Icon className="size-5" aria-hidden="true" />
        </div>
        <CardTitle className="mt-2">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardFooter className="mt-auto">
        <Button
          variant="outline"
          className="w-full"
          disabled={disabled}
          onClick={onClick}
        >
          {busy ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <DownloadIcon data-icon="inline-start" />
          )}
          {busy ? t("Menyiapkan...", "Preparing...") : action}
        </Button>
      </CardFooter>
    </Card>
  )
}
