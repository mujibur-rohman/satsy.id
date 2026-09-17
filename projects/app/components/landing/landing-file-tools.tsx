"use client"

import { CheckIcon, Clock3Icon } from "lucide-react"

import {
  fileTools,
  type FileTool,
} from "@/components/landing/file-tools-content"
import { PhonePreview } from "@/components/landing/phone-preview"
import { useI18n } from "@/components/locale-provider"
import { Mascot } from "@/components/mascot"
import { Badge } from "@/components/ui/badge"
import {
  CompoundTabs,
  CompoundTabsContent,
  CompoundTabsList,
  CompoundTabsTrigger,
} from "@/components/ui/compound-tabs"

/**
 * Pilar kedua: file, foto, dan tools. Satu tab satu mockup, supaya pengunjung
 * melihat satu contoh dalam satu waktu — bukan empat HP berjejer.
 */
export function LandingFileTools() {
  const { t } = useI18n()
  const tools = fileTools(t)

  return (
    <section
      id="file-tools"
      aria-labelledby="file-tools-judul"
      className="scroll-mt-24 border-t border-border bg-secondary/20"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-16">
        <div className="flex max-w-2xl flex-col gap-3">
          <p className="text-label text-primary-text">
            {t("File & tools", "Files & tools")}
          </p>
          <h2
            id="file-tools-judul"
            className="text-h1 text-balance text-foreground"
          >
            {t("Simpan sekali, minta kapan saja.", "Save once, ask anytime.")}
          </h2>
          <p className="text-body-lg text-pretty text-muted-foreground">
            {t(
              "File, foto, dan dokumen yang kamu titipkan bisa diminta lagi lewat chat. Tools untuk PDF dan video sedang disiapkan.",
              "Files, photos, and documents you save can be requested again in chat. PDF and video tools are on the way."
            )}
          </p>
        </div>

        <CompoundTabs defaultValue={tools[0].id} className="gap-10">
          <CompoundTabsList
            aria-label={t("Pilih contoh", "Choose an example")}
            className="h-auto w-full flex-wrap justify-start gap-2 bg-transparent p-0"
          >
            {tools.map(({ id, icon: Icon, label, available }) => (
              <CompoundTabsTrigger
                key={id}
                value={id}
                className="h-auto min-h-11 flex-none gap-2 rounded-4xl border-border bg-card px-4 py-2 text-label text-foreground hover:border-border-strong data-[state=active]:border-primary data-[state=active]:bg-secondary data-[state=active]:shadow-none dark:data-[state=active]:border-primary dark:data-[state=active]:bg-secondary"
              >
                <Icon aria-hidden="true" className="size-4 text-primary-text" />
                {label}
                {available ? null : (
                  <span className="text-caption text-muted-foreground">
                    {t("· segera", "· soon")}
                  </span>
                )}
              </CompoundTabsTrigger>
            ))}
          </CompoundTabsList>

          {tools.map((tool) => (
            <CompoundTabsContent key={tool.id} value={tool.id}>
              <ToolPanel tool={tool} />
            </CompoundTabsContent>
          ))}
        </CompoundTabs>
      </div>
    </section>
  )
}

function ToolPanel({ tool }: { tool: FileTool }) {
  const { t } = useI18n()

  return (
    <div className="grid items-center gap-10 md:grid-cols-[1fr_18rem] md:gap-16">
      <div className="flex flex-col items-start gap-5">
        <Mascot
          pose={tool.mascot}
          size={112}
          decorative
          className="h-28 w-auto"
        />

        {tool.available ? (
          <Badge className="h-7 bg-success-tint px-3 text-success-text">
            <CheckIcon aria-hidden="true" />
            <span className="text-caption">
              {t("Sudah bisa dipakai", "Available now")}
            </span>
          </Badge>
        ) : (
          <Badge className="h-7 bg-warning-tint px-3 text-warning-text">
            <Clock3Icon aria-hidden="true" />
            <span className="text-caption">
              {t("Segera hadir", "Coming soon")}
            </span>
          </Badge>
        )}

        <div className="flex flex-col gap-3">
          <h3 className="text-h1 text-balance text-foreground">{tool.title}</h3>
          <p className="max-w-[52ch] text-body-lg text-pretty text-muted-foreground">
            {tool.body}
          </p>
        </div>

        <div className="flex w-full max-w-md flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <p className="text-label text-foreground">
            {t("Yang terjadi di preview", "What happens in the preview")}
          </p>
          <ol className="flex flex-col gap-2">
            {tool.steps.map((step, index) => (
              <li
                key={index}
                className="grid grid-cols-[3.5rem_1fr] gap-2 text-body"
              >
                <span className="text-caption leading-6 text-muted-foreground">
                  {step.from === "user" ? t("Kamu", "You") : "Satsy"}
                </span>
                <span
                  className={
                    step.from === "user"
                      ? "text-foreground"
                      : "text-muted-foreground"
                  }
                >
                  {step.text}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <PhonePreview
        mockup={tool.mockup}
        alt={tool.alt}
        className="mx-auto w-full max-w-64 md:max-w-72"
        caption={
          tool.available
            ? t(
                "Ilustrasi percakapan",
                "Illustrative conversation, shown in Indonesian"
              )
            : t(
                "Konsep fitur, belum bisa dipakai",
                "Feature concept, not yet available"
              )
        }
      />
    </div>
  )
}
