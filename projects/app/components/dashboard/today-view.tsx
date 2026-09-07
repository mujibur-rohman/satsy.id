"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { ArrowUpRightIcon, PlusIcon, SunIcon } from "lucide-react"
import { useSession } from "@/hooks/use-session"
import { loadAgenda } from "@/lib/query/agenda"
import type { Item } from "@/lib/api/types"
import { queryKeys } from "@/lib/query/keys"
import { agendaGroup, scheduledAt } from "@/lib/agenda"
import { ROUTES } from "@/lib/routes"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card"
import { LinkedChannels } from "./linked-channels"
import { ReminderEditor } from "./reminder-editor"
import { AgendaRow } from "./agenda-row"
import { AgendaLoading, AgendaError, AgendaEmpty } from "./agenda-feedback"
import { useI18n } from "@/components/locale-provider"

export function TodayView() {
  const { locale, t } = useI18n()
  const { user } = useSession()
  const zone = user?.timezone ?? "Asia/Jakarta"
  const [now, setNow] = useState<Date | null>(null)
  const [editing, setEditing] = useState<Item | "new" | null>(null)
  useEffect(() => {
    const tick = () => setNow(new Date())
    tick()
    const timer = setInterval(tick, 60000)
    return () => clearInterval(timer)
  }, [])
  const result = useQuery({
    queryKey: [...queryKeys.items.lists(), "today-agenda"],
    queryFn: loadAgenda,
    refetchInterval: 60000,
  })
  const items = (result.data?.items ?? []).filter(
    (item) => item.status === "active" || item.status === "snoozed"
  )
  const groups = [
    {
      key: "overdue",
      title: t("Perlu ditindaklanjuti", "Needs follow-up"),
      description: t(
        "Jadwal sebelumnya yang belum selesai.",
        "Earlier items that are still open."
      ),
    },
    {
      key: "today",
      title: t("Agenda hari ini", "Today's agenda"),
      description: t(
        "Satu per satu, sesuai waktunya.",
        "One at a time, right on schedule."
      ),
    },
    {
      key: "unscheduled",
      title: t("Tugas tanpa jadwal", "Unscheduled tasks"),
      description: t(
        "Pilih yang ingin kamu kerjakan berikutnya.",
        "Choose what you want to work on next."
      ),
    },
  ].map((group) => ({
    ...group,
    items: now
      ? items
          .filter((item) => agendaGroup(item, now, zone) === group.key)
          .sort((a, b) =>
            (scheduledAt(a) ?? "").localeCompare(scheduledAt(b) ?? "")
          )
      : [],
  }))
  const todayCount = groups[1].items.length
  const visibleCount = groups.reduce(
    (sum, group) => sum + group.items.length,
    0
  )
  const ready = now && !result.isPending && !result.isError
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            {now
              ? new Intl.DateTimeFormat(locale, {
                  timeZone: zone,
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                }).format(now)
              : t("Agenda harian", "Daily agenda")}
          </p>
          <h1 className="text-h1">{t("Hari Ini", "Today")}</h1>
          <p className="text-muted-foreground">
            {user?.displayName ? `${user.displayName.split(" ")[0]}, ` : ""}
            {t(
              "yuk beri ruang untuk yang penting.",
              "make room for what matters."
            )}
          </p>
        </div>
        <Button onClick={() => setEditing("new")} className="min-h-11">
          <PlusIcon data-icon="inline-start" />
          {t("Tambah pengingat", "Add reminder")}
        </Button>
      </header>
      <section
        className="flex flex-wrap items-center gap-6 rounded-2xl bg-secondary p-6 sm:p-8"
        aria-label={t("Ringkasan hari ini", "Today's summary")}
      >
        <SunIcon className="size-10 text-primary-text" aria-hidden="true" />
        <div className="flex-1">
          <p className="text-h2">
            {ready
              ? t(
                  `${todayCount} agenda untuk hari ini`,
                  `${todayCount} items today`
                )
              : t("Rencanakan hari dengan tenang", "Plan your day calmly")}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            {ready && groups[0].items.length
              ? t(
                  `${groups[0].items.length} agenda sebelumnya masih perlu perhatian.`,
                  `${groups[0].items.length} earlier items still need attention.`
                )
              : t(
                  "Pengingat, tugas, dan acara dalam satu tempat.",
                  "Reminders, tasks, and events in one place."
                )}
          </p>
        </div>
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href={ROUTES.reminders} />}
          className="min-h-11"
        >
          {t("Semua pengingat", "All reminders")}
          <ArrowUpRightIcon data-icon="inline-end" />
        </Button>
      </section>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0" aria-busy={result.isFetching}>
          {result.isPending || !now ? (
            <AgendaLoading />
          ) : result.isError ? (
            <AgendaError retry={() => void result.refetch()} />
          ) : !visibleCount ? (
            <section className="rounded-2xl border border-border bg-card">
              <AgendaEmpty onCreate={() => setEditing("new")} />
            </section>
          ) : (
            <div className="flex flex-col gap-8">
              {groups
                .filter((group) => group.items.length)
                .map((group) => (
                  <section key={group.key} aria-label={group.title}>
                    <div className="mb-4 flex items-center gap-3">
                      <h2 className="text-h3">{group.title}</h2>
                      <Badge variant="secondary">{group.items.length}</Badge>
                    </div>
                    <p className="mb-4 text-sm text-muted-foreground">
                      {group.description}
                    </p>
                    <ul className="rounded-2xl border border-border bg-card p-2">
                      {group.items.map((item) => (
                        <AgendaRow
                          key={item.id}
                          item={item}
                          zone={zone}
                          onEdit={setEditing}
                        />
                      ))}
                    </ul>
                  </section>
                ))}
            </div>
          )}
        </div>
        <aside className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>
                {t("Tempat Satsy mengingatkan", "Where Satsy reminds you")}
              </CardTitle>
              <CardDescription>
                {t(
                  "Hubungkan kanal agar pengingat sampai ke kamu.",
                  "Connect a channel so reminders can reach you."
                )}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LinkedChannels />
            </CardContent>
          </Card>
          <div className="px-2 text-sm leading-relaxed text-muted-foreground">
            <p className="font-medium text-foreground">
              {t("Ritme kamu, waktu kamu", "Your rhythm, your time")}
            </p>
            <p className="mt-2">
              {t(
                `Semua agenda mengikuti zona waktu ${zone}. Pengingat yang ditunda muncul kembali sesuai jadwal barunya.`,
                `All agenda items follow ${zone}. Snoozed reminders return on their new schedule.`
              )}
            </p>
          </div>
        </aside>
      </div>
      {editing && (
        <ReminderEditor
          key={editing === "new" ? "new" : editing.id}
          item={editing === "new" ? undefined : editing}
          zone={zone}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}
