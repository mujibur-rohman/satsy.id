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

export function TodayView() {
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
      title: "Perlu ditindaklanjuti",
      description: "Jadwal sebelumnya yang belum selesai.",
    },
    {
      key: "today",
      title: "Agenda hari ini",
      description: "Satu per satu, sesuai waktunya.",
    },
    {
      key: "unscheduled",
      title: "Tugas tanpa jadwal",
      description: "Pilih yang ingin kamu kerjakan berikutnya.",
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
              ? new Intl.DateTimeFormat("id-ID", {
                  timeZone: zone,
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                }).format(now)
              : "Agenda harian"}
          </p>
          <h1 className="text-h1">Hari Ini</h1>
          <p className="text-muted-foreground">
            {user?.displayName ? `${user.displayName.split(" ")[0]}, ` : ""}yuk
            beri ruang untuk yang penting.
          </p>
        </div>
        <Button onClick={() => setEditing("new")} className="min-h-11">
          <PlusIcon data-icon="inline-start" />
          Tambah pengingat
        </Button>
      </header>
      <section
        className="flex flex-wrap items-center gap-6 rounded-2xl bg-secondary p-6 sm:p-8"
        aria-label="Ringkasan hari ini"
      >
        <SunIcon className="size-10 text-primary-text" aria-hidden="true" />
        <div className="flex-1">
          <p className="text-h2">
            {ready
              ? `${todayCount} agenda untuk hari ini`
              : "Rencanakan hari dengan tenang"}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            {ready && groups[0].items.length
              ? `${groups[0].items.length} agenda sebelumnya masih perlu perhatian.`
              : "Pengingat, tugas, dan acara dalam satu tempat."}
          </p>
        </div>
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href={ROUTES.reminders} />}
          className="min-h-11"
        >
          Semua pengingat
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
              <CardTitle>Tempat Satsy mengingatkan</CardTitle>
              <CardDescription>
                Hubungkan kanal agar pengingat sampai ke kamu.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LinkedChannels />
            </CardContent>
          </Card>
          <div className="px-2 text-sm leading-relaxed text-muted-foreground">
            <p className="font-medium text-foreground">
              Ritme kamu, waktu kamu
            </p>
            <p className="mt-2">
              Semua agenda mengikuti zona waktu {zone}. Pengingat yang ditunda
              muncul kembali sesuai jadwal barunya.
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
