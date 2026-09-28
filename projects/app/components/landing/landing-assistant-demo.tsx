"use client"

import { useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { BellRingIcon, CheckIcon, RotateCcwIcon } from "lucide-react"

import { Mascot } from "@/components/mascot"
import { translate, type SupportedLocale } from "@/lib/i18n"

/** One conversation, with an optional replay. Feature sections stay visible. */
export function LandingAssistantDemo({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const [replay, setReplay] = useState(0)
  const reduceMotion = useReducedMotion()
  const enter = (step: number) => ({
    initial:
      replay === 0 || reduceMotion ? (false as const) : { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: reduceMotion ? 0 : 0.25,
      delay: reduceMotion ? 0 : step * 0.16,
    },
  })

  return (
    <div className="relative mx-auto w-full max-w-[560px] min-w-0 pb-8 lg:pb-0">
      <div
        className="absolute inset-x-8 top-8 bottom-8 rounded-[48px] bg-secondary/60"
        aria-hidden="true"
      />
      <figure className="relative mx-auto w-full max-w-[480px] min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-modal">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-4xl bg-primary font-heading text-h3 text-primary-foreground"
            aria-hidden="true"
          >
            S
          </span>
          <div>
            <p className="text-label font-semibold text-foreground">Satsy</p>
            <p className="text-caption text-muted-foreground">
              {t("Asisten AI kamu", "Your AI assistant")}
            </p>
          </div>
        </div>
        <div key={replay} className="flex flex-col gap-5 px-5 py-8 sm:px-7">
          <motion.p
            {...enter(0)}
            className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-3 text-body text-primary-foreground"
          >
            <span className="sr-only">{t("Kamu: ", "You: ")}</span>
            {t(
              "Besok jam 9 pagi ingetin kirim invoice ke klien ya",
              "Remind me to send the client invoice tomorrow at 9 AM"
            )}
          </motion.p>
          <motion.p
            {...enter(1)}
            className="max-w-[88%] rounded-2xl rounded-bl-sm bg-secondary px-4 py-3 text-body text-secondary-foreground"
          >
            <span className="sr-only">Satsy: </span>
            {t(
              "Siap, aku ingatkan besok pukul 09.00 untuk kirim invoice ke klien.",
              "Got it. I'll remind you to send the client invoice tomorrow at 9 AM."
            )}
          </motion.p>
          <motion.div
            {...enter(2)}
            className="flex items-center gap-3 rounded-xl border border-border bg-background px-4 py-4"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-success-tint text-success-text">
              <BellRingIcon className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-label text-foreground">
                {t("Kirim invoice ke klien", "Send the client invoice")}
              </p>
              <p className="text-caption text-muted-foreground">
                {t("Besok, 09.00", "Tomorrow, 9 AM")}
              </p>
            </div>
            <CheckIcon
              className="size-4 shrink-0 text-success-text"
              aria-hidden="true"
            />
          </motion.div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-2">
          <figcaption className="text-caption text-muted-foreground">
            {t("Contoh percakapan", "Example conversation")}
          </figcaption>
          <button
            type="button"
            onClick={() => setReplay((value) => value + 1)}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-caption text-primary-text hover:bg-secondary"
          >
            <RotateCcwIcon className="size-4" aria-hidden="true" />
            {t("Putar contoh", "Replay example")}
          </button>
        </div>
      </figure>
      <div
        className="pointer-events-none absolute -bottom-2 -left-5 hidden sm:block lg:-left-8"
        aria-hidden="true"
      >
        <Mascot
          pose="waving"
          size={112}
          decorative
          priority
          className="h-28 w-auto mascot-enter"
        />
      </div>
    </div>
  )
}
