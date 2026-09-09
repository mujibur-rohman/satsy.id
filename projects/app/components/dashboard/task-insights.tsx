"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { SendIcon } from "lucide-react"
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card"
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert"
import { Separator } from "@/components/ui/separator"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/locale-provider"
import { usePreferences } from "@/hooks/use-preferences"
import { useChannels } from "@/hooks/use-channels"
import { localInput } from "@/lib/agenda"
import type { Item } from "@/lib/api/types"
import { ROUTES } from "@/lib/routes"
import { DashboardNotes } from "./dashboard-notes"

export function TaskInsights({ items, zone }: { items: Item[]; zone: string }) {
  const { t } = useI18n()
  const [today, setToday] = useState("")
  const channels = useChannels()
  const preferences = usePreferences()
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
  const linked = channels.data?.some(
    (link) => link.channel === preferences.data?.primaryChannel && !!link.linkedAt
  )
  return (
    <aside className="grid items-start gap-5 lg:grid-cols-2 2xl:grid-cols-1">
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
        <CardContent className="flex flex-col gap-5">
          <div className="flex items-center gap-5">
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
            <dl className="flex flex-col gap-2 text-xs">
              <div>
                <dt className="text-muted-foreground">
                  {t("Belum dimulai", "Not started")}
                </dt>
                <dd className="font-medium">
                  {items.filter((item) => item.status === "active").length}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  {t("Dikerjakan", "In progress")}
                </dt>
                <dd className="font-medium">
                  {items.filter((item) => item.status === "in_progress").length}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  {t("Selesai minggu ini", "Completed this week")}
                </dt>
                <dd className="font-medium">{completed}</dd>
              </div>
            </dl>
          </div>
          <Separator />
          <Alert>
            <SendIcon />
            <AlertTitle>
              {channels.isPending
                ? t("Memeriksa kanal aktif…", "Checking active channel…")
                : channels.isError
                  ? t(
                      "Status kanal belum tersedia",
                      "Channel status unavailable"
                    )
                  : linked
                    ? t("Kanal aktif tertaut", "Active channel linked")
                    : t("Kanal aktif belum tertaut", "Active channel not linked")}
            </AlertTitle>
            <AlertDescription>
              {t(
                "Kelola pengingat melalui kanal aktif. Waktu notifikasi mengikuti jadwal pengingat yang kamu atur.",
                "Manage reminders through your active channel. Notifications follow the reminder schedule you set."
              )}
              <Button
                variant="link"
                nativeButton={false}
                render={<Link href={ROUTES.settings} />}
              >
                {t("Atur koneksi", "Manage connection")}
              </Button>
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
      <DashboardNotes zone={zone} compact />
    </aside>
  )
}
