"use client"

import { useEffect, useState } from "react"
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/mantine/primitives"
import { useI18n } from "@/components/locale-provider"
import { localInput } from "@/lib/agenda"
import type { Item } from "@/lib/api/types"
import { DashboardNotes } from "./dashboard-notes"

export function TaskInsights({ items, zone }: { items: Item[]; zone: string }) {
  const { t } = useI18n()
  const [today, setToday] = useState("")
  useEffect(() => {
    const tick = () => setToday(localInput(new Date(), zone).slice(0, 10))
    tick()
    const timer = setInterval(tick, 60000)
    return () => clearInterval(timer)
  }, [zone])
  const anchor = new Date(`${today || "2000-01-01"}T00:00:00Z`)
  anchor.setUTCDate(anchor.getUTCDate() - ((anchor.getUTCDay() + 6) % 7))
  const start = anchor.toISOString().slice(0, 10)
  anchor.setUTCDate(anchor.getUTCDate() + 7)
  const end = anchor.toISOString().slice(0, 10)
  const dayOf = (value: string | null) =>
    value ? localInput(new Date(value), zone).slice(0, 10) : ""
  const inWeek = (value: string | null) => {
    const day = dayOf(value)
    return day >= start && day < end
  }
  const completed = today
    ? items.filter((item) => item.status === "done" && inWeek(item.completedAt))
        .length
    : 0
  const pending = today
    ? items.filter((item) => item.status !== "done" && inWeek(item.dueAt))
        .length
    : 0
  const total = completed + pending
  const percent = total ? Math.round((completed / total) * 100) : 0
  return (
    <aside className="my-3 grid items-start gap-4 lg:grid-cols-2 2xl:my-10 2xl:grid-cols-1">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("Fokus minggu ini", "This week's focus")}</h2>
          </CardTitle>
          <CardDescription>
            {t(
              `${completed} tugas selesai minggu ini · ${pending} tenggat minggu ini belum selesai.`,
              `${completed} tasks completed this week · ${pending} deadlines this week still open.`
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            <div
              className="relative size-28 shrink-0"
              role="img"
              aria-label={t(
                `${percent}% selesai dari tugas selesai minggu ini dan tenggat tersisa.`,
                `${percent}% completed out of this week's completions and remaining deadlines.`
              )}
            >
              <svg
                viewBox="0 0 100 100"
                className="size-full -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  className="stroke-secondary"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  className="stroke-primary"
                  strokeWidth="8"
                  strokeLinecap="round"
                  pathLength="100"
                  strokeDasharray={`${percent} 100`}
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center font-heading text-h2">
                {percent}%
              </span>
            </div>
            <dl className="flex min-w-0 flex-col gap-2 text-xs">
              <div className="flex items-center gap-2">
                <dt className="text-muted-foreground">
                  {t("Belum dimulai", "Not started")}
                </dt>
                <dd className="order-first flex size-6 shrink-0 items-center justify-center rounded-full bg-muted font-medium tabular-nums">
                  {items.filter((item) => item.status === "active").length}
                </dd>
              </div>
              <div className="flex items-center gap-2">
                <dt className="text-muted-foreground">
                  {t("Dikerjakan", "In progress")}
                </dt>
                <dd className="order-first flex size-6 shrink-0 items-center justify-center rounded-full bg-warning-tint font-medium text-warning-text tabular-nums">
                  {items.filter((item) => item.status === "in_progress").length}
                </dd>
              </div>
              <div className="flex items-center gap-2">
                <dt className="text-muted-foreground">
                  {t("Selesai minggu ini", "Completed this week")}
                </dt>
                <dd className="order-first flex size-6 shrink-0 items-center justify-center rounded-full bg-success-tint font-medium text-success-text tabular-nums">
                  {completed}
                </dd>
              </div>
            </dl>
          </div>
        </CardContent>
      </Card>
      <DashboardNotes zone={zone} compact />
    </aside>
  )
}
