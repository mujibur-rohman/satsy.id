"use client"

import {
  DownloadIcon,
  FileInputIcon,
  FileOutputIcon,
  FolderLockIcon,
  MessageCircleIcon,
} from "lucide-react"
import { useI18n } from "@/components/locale-provider"
import {
  Badge,
  BadgeColor,
  BadgeVariant,
  Button,
  ButtonColor,
  ButtonSize,
  ButtonVariant,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Skeleton,
} from "@/components/mantine/primitives"
import { useDownloadAttachment } from "@/hooks/use-attachments"
import { usePdfCapabilities, usePdfJobs } from "@/hooks/use-pdf-tools"
import { formatBytes, formatDateTime } from "@/lib/format"
import type { PdfJob, PdfJobFile } from "@/lib/api/types"

const STATUS = {
  running: ["Diproses", "Processing"],
  succeeded: ["Selesai", "Completed"],
  partial: ["Sebagian", "Partial"],
  failed: ["Gagal", "Failed"],
} as const

export function PdfToolsView() {
  const { locale, t } = useI18n()
  const capabilities = usePdfCapabilities()
  const jobs = usePdfJobs()

  return (
    <section className="flex w-full max-w-[1400px] min-w-0 flex-col gap-8 self-center">
      <header className="flex flex-col gap-2">
        <h1 className="text-h2 text-foreground sm:text-h1">PDF Tools</h1>
        <p className="max-w-[70ch] text-body text-pretty text-muted-foreground">
          {t(
            "Kirim file dan instruksi lewat chat. Hasilnya tersimpan di Dokumen atau Foto sesuai jenis file, sementara file sumber tetap utuh.",
            "Send files and instructions through chat. Results are saved in Documents or Photos based on file type, while source files stay intact."
          )}
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>{t("Cara menggunakan", "How to use")}</CardTitle>
          <CardDescription>
            {t(
              "Contoh: “Gabungkan CV lalu sertifikat, namanya Lamaran.pdf.”",
              "Example: “Merge the CV, then the certificate, and name it Application.pdf.”"
            )}
          </CardDescription>
          <CardAction>
            <Badge color={BadgeColor.Info} variant={BadgeVariant.Light}>
              Chat
            </Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <Info
            icon={MessageCircleIcon}
            title={t("Perintah biasa", "Natural commands")}
            text={t(
              "Sebut operasi, file, halaman, dan nama hasil jika perlu.",
              "Name the operation, files, pages, and output name when needed."
            )}
          />
          <Info
            icon={FolderLockIcon}
            title={t("Tersimpan di File", "Saved in Files")}
            text={t(
              "Input dan output privat; hasil tetap masuk hitungan storage.",
              "Inputs and outputs stay private; results count toward storage."
            )}
          />
          <Info
            icon={FileOutputIcon}
            title={t("Kapasitas diperiksa", "Capacity checked")}
            text={t(
              "Kalau tidak cukup, proses ditolak dan kamu perlu membersihkan file dulu.",
              "If space is insufficient, the job is rejected until you clean up files."
            )}
          />
        </CardContent>
      </Card>

      <div className="flex flex-col gap-4">
        <div>
          <h2 className="text-h3 text-foreground">
            {t("12 fitur yang tersedia", "12 available features")}
          </h2>
          <p className="text-body text-muted-foreground">
            {t(
              "Cakupan dibatasi ke PDF01–PDF12.",
              "The catalog is limited to PDF01–PDF12."
            )}
          </p>
        </div>
        {capabilities.isPending ? (
          <Skeleton className="h-64 w-full rounded-xl" />
        ) : capabilities.isError ? (
          <p className="text-body text-destructive-text">
            {t(
              "Informasi fitur belum bisa dimuat.",
              "Feature information could not be loaded."
            )}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {capabilities.data?.capabilities.map((capability) => (
              <Card key={capability.id} size="sm">
                <CardHeader>
                  <CardTitle>{capability.name}</CardTitle>
                  <CardAction>
                    <Badge variant={BadgeVariant.Outline}>
                      {capability.id}
                    </Badge>
                  </CardAction>
                </CardHeader>
                <CardContent>
                  <p className="text-body text-muted-foreground">
                    {capability.description}
                  </p>
                </CardContent>
                <CardFooter className="justify-between text-caption text-muted-foreground">
                  <span>{capability.accepts}</span>
                  <span>→ {capability.produces}</span>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-4">
        <div>
          <h2 className="text-h3 text-foreground">
            {t("Riwayat generate", "Generation history")}
          </h2>
          <p className="text-body text-muted-foreground">
            {t(
              "Input dan lampiran output setiap pekerjaan.",
              "Inputs and output attachments for each job."
            )}
          </p>
        </div>
        {jobs.isPending ? (
          <Skeleton className="h-48 w-full rounded-xl" />
        ) : jobs.isError ? (
          <p className="text-body text-destructive-text">
            {t("Riwayat belum bisa dimuat.", "History could not be loaded.")}
          </p>
        ) : jobs.data?.length ? (
          <div className="flex flex-col gap-3">
            {jobs.data.map((job) => (
              <JobCard key={job.id} job={job} locale={locale} />
            ))}
          </div>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>{t("Belum ada hasil", "No results yet")}</CardTitle>
              <CardDescription>
                {t(
                  "Setelah kamu memakai PDF tools lewat chat, input dan output-nya muncul di sini.",
                  "After using PDF tools in chat, its inputs and outputs appear here."
                )}
              </CardDescription>
            </CardHeader>
          </Card>
        )}
      </div>
    </section>
  )
}

function Info({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof MessageCircleIcon
  title: string
  text: string
}) {
  return (
    <div className="flex items-start gap-3">
      <Icon
        className="mt-0.5 size-5 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
      <div className="flex flex-col gap-1">
        <p className="font-medium text-foreground">{title}</p>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
    </div>
  )
}

function JobCard({ job, locale }: { job: PdfJob; locale: string }) {
  const { t } = useI18n()
  const color =
    job.status === "succeeded"
      ? BadgeColor.Success
      : job.status === "failed"
        ? BadgeColor.Error
        : job.status === "partial"
          ? BadgeColor.Warning
          : BadgeColor.Info
  return (
    <Card>
      <CardHeader>
        <CardTitle>{job.operation}</CardTitle>
        <CardDescription>
          {formatDateTime(job.createdAt, undefined, locale)} ·{" "}
          {formatBytes(job.inputBytes)} → {formatBytes(job.outputBytes)}
        </CardDescription>
        <CardAction>
          <Badge color={color} variant={BadgeVariant.Light} dot>
            {t(STATUS[job.status][0], STATUS[job.status][1])}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-5 lg:grid-cols-2">
        <FileList
          icon={FileInputIcon}
          title={t("Input", "Inputs")}
          files={job.inputs}
        />
        <FileList
          icon={FileOutputIcon}
          title={t("Output", "Outputs")}
          files={job.outputs}
        />
        {job.note ? (
          <p className="text-sm text-muted-foreground lg:col-span-2">
            {job.note}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}

function FileList({
  icon: Icon,
  title,
  files,
}: {
  icon: typeof FileInputIcon
  title: string
  files: PdfJobFile[]
}) {
  const download = useDownloadAttachment()
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center gap-2">
        <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
        <h3 className="font-medium text-foreground">{title}</h3>
      </div>
      {files.length ? (
        <ul className="flex flex-col gap-2">
          {files.map((file) => (
            <li
              key={file.id}
              className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-border p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {file.filename}
                </p>
                <p className="text-caption text-muted-foreground">
                  {formatBytes(file.sizeBytes)}
                </p>
              </div>
              <Button
                size={ButtonSize.XS}
                variant={ButtonVariant.Text}
                color={ButtonColor.DefaultGray}
                iconOnly
                aria-label={`Download ${file.filename}`}
                disabled={!file.downloadable || download.isPending}
                onClick={() => download.mutate(file.id)}
              >
                <DownloadIcon data-icon="inline-start" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">—</p>
      )}
    </div>
  )
}
