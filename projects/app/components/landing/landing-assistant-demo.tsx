"use client"

import { useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import {
  BellRingIcon,
  CalendarDaysIcon,
  ListTodoIcon,
  RotateCcwIcon,
  WalletIcon,
} from "lucide-react"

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
              "Satsy, hari ini aku perlu ngapain aja?",
              "Satsy, what do I have on today?"
            )}
          </motion.p>
          <motion.p
            {...enter(1)}
            className="max-w-[88%] rounded-2xl rounded-bl-sm bg-secondary px-4 py-3 text-body text-secondary-foreground"
          >
            <span className="sr-only">Satsy: </span>
            {t(
              "Ini yang ada di agendamu hari ini. Aku bantu ingatkan yang penting.",
              "Here’s what’s on your schedule today. I’ll help you keep track."
            )}
          </motion.p>
          <motion.div
            {...enter(2)}
            className="rounded-xl border border-border bg-background px-4 py-4"
          >
            <p className="mb-3 text-caption font-semibold text-foreground">
              {t("Hari ini", "Today")}
            </p>
            <ul className="divide-y divide-border">
              {[
                {
                  icon: CalendarDaysIcon,
                  title: t("Meeting tim", "Team meeting"),
                  detail: t("10.00 · Acara", "10 AM · Event"),
                },
                {
                  icon: ListTodoIcon,
                  title: t("Review desain", "Review design"),
                  detail: t("Sebelum 17.00 · Tugas", "Before 5 PM · Task"),
                },
                {
                  icon: BellRingIcon,
                  title: t("Bayar internet", "Pay for internet"),
                  detail: t("16.00 · Pengingat", "4 PM · Reminder"),
                },
                {
                  icon: WalletIcon,
                  title: t("Pengeluaran hari ini", "Today's spending"),
                  detail: t("Rp35.000 · Keuangan", "Rp35,000 · Finance"),
                },
              ].map(({ icon: Icon, title, detail }) => (
                <li
                  key={title}
                  className="flex items-center gap-3 py-2 first:pt-0 last:pb-0"
                >
                  <Icon
                    className="size-4 shrink-0 text-primary-text"
                    aria-hidden="true"
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <span className="text-label text-foreground">{title}</span>
                    <span className="text-caption text-muted-foreground">
                      {detail}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      </figure>
      <div
        className="pointer-events-none absolute -bottom-2 hidden sm:-left-14 sm:block lg:-left-28"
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
