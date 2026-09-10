"use client"

import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import {
  ArrowRightIcon,
  BellRingIcon,
  CalendarDaysIcon,
  CheckCheckIcon,
  CircleCheckIcon,
  ListTodoIcon,
  PlusIcon,
  RefreshCwIcon,
  SendIcon,
  Settings2Icon,
  UsersIcon,
} from "lucide-react"
import { useSession } from "@/hooks/use-session"
import { useChannels } from "@/hooks/use-channels"
import { useItems } from "@/hooks/use-items"
import { useI18n } from "@/components/locale-provider"
import { loadDashboard } from "@/lib/query/dashboard"
import { queryKeys } from "@/lib/query/keys"
import type { Item } from "@/lib/api/types"
import { localInput, inputToUtc, scheduledAt, displayTime } from "@/lib/agenda"
import { dayLabel } from "@/lib/event-calendar"
import { ROUTES } from "@/lib/routes"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Empty, EmptyHeader, EmptyDescription } from "@/components/ui/empty"
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardAction,
} from "@/components/ui/card"
import { LinkedChannels } from "./linked-channels"
import { ReminderEditor } from "./reminder-editor"
import { TaskEditor } from "./task-editor"
import { EventEditor } from "./event-editor"
import { AgendaRow } from "./agenda-row"
import { AgendaLoading, AgendaError, AgendaEmpty } from "./agenda-feedback"
import { DashboardCalendar } from "./dashboard-calendar"
import { DashboardNotes } from "./dashboard-notes"
import { cn } from "@/lib/utils"

function Heading({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <CardHeader>
      <CardTitle>
        <h2 className="flex items-center gap-2">
          {icon}
          {title}
        </h2>
      </CardTitle>
      {description && <CardDescription>{description}</CardDescription>}
      {action && <CardAction>{action}</CardAction>}
    </CardHeader>
  )
}
function SeeAll({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      nativeButton={false}
      render={<Link href={href} />}
    >
      {children}
      <ArrowRightIcon data-icon="inline-end" />
    </Button>
  )
}

export function TodayView() {
  const { locale, t } = useI18n()
  const { user } = useSession()
  const zone = user?.timezone ?? "Asia/Jakarta"
  const [now, setNow] = useState<Date | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [filter, setFilter] = useState("all")
  const [editing, setEditing] = useState<Item | "reminder" | "task" | null>(
    null
  )
  useEffect(() => {
    const tick = () => setNow(new Date())
    tick()
    const timer = setInterval(tick, 60000)
    return () => clearInterval(timer)
  }, [])
  const today = now ? localInput(now, zone).slice(0, 10) : ""
  const day = selected ?? today
  const result = useQuery({
    queryKey: [...queryKeys.items.lists(), "dashboard", user?.id, zone, today],
    queryFn: () => loadDashboard(inputToUtc(`${today}T00:00`, zone)),
    enabled: !!today && !!user,
    refetchInterval: 60000,
  })
  const channels = useChannels({ poll: 60000 })
  const contacts = useItems({ kind: ["contact"], status: ["active"], limit: 3 })
  const items = result.data?.items ?? []
  const open = items.filter((item) =>
    ["active", "in_progress", "snoozed"].includes(item.status)
  )
  const dayOf = (value: string | null) =>
    value ? localInput(new Date(value), zone).slice(0, 10) : ""
  const done = items.filter(
    (item) => item.status === "done" && dayOf(item.completedAt) === today
  )
  const todayOpen = open.filter((item) => dayOf(scheduledAt(item)) === today)
  const reminders = open.filter((item) => item.kind === "reminder")
  const tasks = open.filter((item) => item.kind === "task")
  const priority = reminders.filter((item) => (item.priority ?? 3) <= 2)
  const upcoming = open.filter(
    (item) =>
      item.kind === "event" &&
      scheduledAt(item) &&
      scheduledAt(item)! >= (now?.toISOString() ?? "")
  )
  const overdue = open.filter(
    (item) => scheduledAt(item) && dayOf(scheduledAt(item)) < today
  )
  const activeChannel = channels.data?.find(
    (channel) => channel.channel === user?.primaryChannel && channel.linkedAt
  )
  const selectedAgenda = open.filter((item) => dayOf(scheduledAt(item)) === day)
  const filtered = (
    filter === "priority"
      ? priority
      : filter === "tasks"
        ? tasks
        : filter === "events"
          ? upcoming
          : selectedAgenda
  ).toSorted((a, b) =>
    (scheduledAt(a) ?? "9999").localeCompare(scheduledAt(b) ?? "9999")
  )
  const ready = !!today && result.isSuccess
  const progressTotal = done.length + todayOpen.length
  const progress = progressTotal
    ? Math.round((done.length / progressTotal) * 100)
    : 0
  const hour = now ? Number(localInput(now, zone).slice(11, 13)) : 0
  const greeting = !now
    ? t("Selamat datang", "Welcome")
    : hour < 11
      ? t("Selamat pagi", "Good morning")
      : hour < 15
        ? t("Selamat siang", "Good afternoon")
        : hour < 18
          ? t("Selamat sore", "Good afternoon")
          : t("Selamat malam", "Good evening")
  const name = user?.displayName?.split(" ")[0]
  const iconClass = "size-5 text-primary-text"
  const stats = [
    {
      title: t("Ritme hari ini", "Today's rhythm"),
      icon: <CircleCheckIcon className={iconClass} />,
      value: ready ? String(done.length) : null,
      unit: t(`dari ${progressTotal} selesai`, `of ${progressTotal} completed`),
      detail: t(
        `${todayOpen.length} agenda tersisa hari ini`,
        `${todayOpen.length} scheduled items remaining today`
      ),
      progress: true,
    },
    {
      title: t("Pengingat belum selesai", "Open reminders"),
      icon: <BellRingIcon className={iconClass} />,
      value: ready ? String(reminders.length) : null,
      unit: t("pengingat", "reminders"),
      detail: t(
        `${reminders.filter((item) => item.status === "snoozed").length} ditunda · ${priority.length} prioritas tinggi`,
        `${reminders.filter((item) => item.status === "snoozed").length} snoozed · ${priority.length} high priority`
      ),
    },
    {
      title: t("Pekerjaan aktif", "Active work"),
      icon: <ListTodoIcon className={iconClass} />,
      value: ready ? String(tasks.length) : null,
      unit: t("tugas belum selesai", "unfinished tasks"),
      detail: t(
        `${tasks.filter((item) => item.status === "in_progress").length} sedang dikerjakan`,
        `${tasks.filter((item) => item.status === "in_progress").length} in progress`
      ),
    },
    {
      title: t("Kanal aktif", "Active channel"),
      icon: <SendIcon className={iconClass} />,
      value: channels.isSuccess
        ? activeChannel
          ? t("Tertaut", "Linked")
          : t("Belum tertaut", "Not linked")
        : null,
      unit: "",
      detail: channels.isError
        ? t("Status belum bisa dimuat", "Could not load status")
        : activeChannel
          ? (activeChannel.displayIdentity ??
            t(
              "Identitas kanal belum tersedia",
              "Channel identity is not available yet"
            ))
          : t("Hubungkan melalui Pengaturan", "Connect in Settings"),
    },
  ]
  const filters = [
    {
      value: "all",
      label: t("Semua agenda", "All agenda"),
      count: selectedAgenda.length,
    },
    {
      value: "priority",
      label: t("Pengingat prioritas", "Priority reminders"),
      count: priority.length,
    },
    {
      value: "tasks",
      label: t("Tugas aktif", "Active tasks"),
      count: tasks.length,
    },
    {
      value: "events",
      label: t("Acara mendatang", "Upcoming events"),
      count: upcoming.length,
    },
  ]

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <header className="flex flex-col gap-6 rounded-2xl bg-secondary/60 p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-2">
            <CalendarDaysIcon className="size-3.5" />
            {today
              ? dayLabel(today, locale)
              : t("Agenda harian", "Daily agenda")}
          </span>
          <Badge variant="outline">{zone}</Badge>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <h1 className="text-h1">
              {greeting}
              {name ? (
                <>
                  , <span className="text-primary-text">{name}.</span>
                </>
              ) : (
                "."
              )}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t(
                "Beri ruang untuk yang penting, selesaikan satu per satu dengan tenang.",
                "Make room for what matters. Take it one step at a time."
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => setEditing("reminder")}>
              <PlusIcon data-icon="inline-start" />
              {t("Tambah pengingat", "Add reminder")}
            </Button>
            <Button
              nativeButton={false}
              render={<Link href={ROUTES.settings} />}
              variant="ghost"
              size="icon"
              aria-label={t("Pengaturan", "Settings")}
            >
              <Settings2Icon />
            </Button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            {t(
              "Ruang harianmu, dalam satu pandangan.",
              "Your day, at a glance."
            )}
          </span>
          <Button
            variant="ghost"
            size="sm"
            disabled={result.isFetching || !today}
            onClick={() => void result.refetch()}
          >
            <RefreshCwIcon data-icon="inline-start" />
            {result.isFetching
              ? t("Memuat…", "Loading…")
              : result.dataUpdatedAt
                ? t(
                    `Diperbarui ${new Date(result.dataUpdatedAt).toLocaleTimeString(locale, { timeZone: zone, hour: "2-digit", minute: "2-digit" })}`,
                    `Updated ${new Date(result.dataUpdatedAt).toLocaleTimeString(locale, { timeZone: zone, hour: "2-digit", minute: "2-digit" })}`
                  )
                : t("Muat ulang", "Refresh")}
          </Button>
        </div>
      </header>
      <section
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        aria-label={t("Ringkasan dashboard", "Dashboard summary")}
      >
        {stats.map((stat) => (
          <Card key={stat.title}>
            <CardHeader>
              <CardDescription>{stat.title}</CardDescription>
              <CardAction>
                <span className="flex size-9 items-center justify-center rounded-lg bg-secondary">
                  {stat.icon}
                </span>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline gap-2">
                {stat.value === null ? (
                  <Skeleton className="h-8 w-16" />
                ) : (
                  <span className="font-heading text-h2">{stat.value}</span>
                )}
                <span className="text-xs text-muted-foreground">
                  {stat.value !== null && stat.unit}
                </span>
              </div>
              {stat.progress && (
                <Progress
                  value={ready ? progress : null}
                  aria-label={t("Progres hari ini", "Today's progress")}
                />
              )}
              <p className="text-xs text-muted-foreground">
                {stat.value !== null
                  ? stat.detail
                  : result.isError || channels.isError
                    ? t("Data belum bisa dimuat", "Could not load data")
                    : t("Menyiapkan ringkasan…", "Preparing summary…")}
              </p>
            </CardContent>
          </Card>
        ))}
      </section>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px] 2xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Tabs
            value={filter}
            onValueChange={(value) => setFilter(String(value))}
          >
            <div className="overflow-x-auto pb-1">
              <TabsList className="h-10">
                {filters.map((entry) => (
                  <TabsTrigger
                    key={entry.value}
                    value={entry.value}
                    className="px-3"
                  >
                    {entry.label}
                    <span className="text-xs opacity-70">
                      {ready ? entry.count : ""}
                    </span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            <TabsContent value={filter}>
              <Card>
                <Heading
                  icon={<BellRingIcon className={iconClass} />}
                  title={
                    filter === "all"
                      ? day === today
                        ? t(
                            "Pengingat & agenda hari ini",
                            "Today's reminders & agenda"
                          )
                        : dayLabel(day, locale)
                      : filters.find((f) => f.value === filter)!.label
                  }
                  description={t(
                    "Jadwalmu mengikuti zona waktu akun.",
                    "Your schedule follows your account timezone."
                  )}
                  action={
                    <SeeAll
                      href={
                        filter === "tasks"
                          ? ROUTES.tasks
                          : filter === "events"
                            ? ROUTES.events
                            : ROUTES.reminders
                      }
                    >
                      {t("Kelola", "Manage")}
                    </SeeAll>
                  }
                />
                <CardContent>
                  {result.isPending || !today ? (
                    <AgendaLoading />
                  ) : result.isError ? (
                    <AgendaError retry={() => void result.refetch()} />
                  ) : filtered.length ? (
                    <>
                      <ul className="flex flex-col gap-2 [&>li]:bg-secondary/40">
                        {filtered.slice(0, 6).map((item) => (
                          <AgendaRow
                            key={item.id}
                            item={item}
                            zone={zone}
                            onEdit={setEditing}
                          />
                        ))}
                      </ul>
                      {filtered.length > 6 && (
                        <p className="mt-3 text-xs text-muted-foreground">
                          {t(
                            `Menampilkan 6 dari ${filtered.length}. Buka halaman terkait untuk daftar lengkap.`,
                            `Showing 6 of ${filtered.length}. Open the relevant page for the full list.`
                          )}
                        </p>
                      )}
                    </>
                  ) : (
                    <AgendaEmpty onCreate={() => setEditing("reminder")} />
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
          {ready && overdue.length > 0 && (
            <Card>
              <Heading
                icon={<BellRingIcon className={iconClass} />}
                title={t("Masih perlu perhatian", "Still needs attention")}
                description={t(
                  `${overdue.length} agenda sebelumnya belum selesai.`,
                  `${overdue.length} earlier items are still open.`
                )}
                action={
                  <SeeAll href={ROUTES.reminders}>{t("Lihat", "View")}</SeeAll>
                }
              />
              <CardContent>
                <ul>
                  {overdue.slice(0, 2).map((item) => (
                    <AgendaRow
                      key={item.id}
                      item={item}
                      zone={zone}
                      onEdit={setEditing}
                    />
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          <Card>
            <Heading
              icon={<ListTodoIcon className={iconClass} />}
              title={t("Manajemen tugas", "Task management")}
              description={t(
                "Fokus kecil untuk kemajuan setiap hari.",
                "Small steps. Steady progress."
              )}
              action={
                <SeeAll href={ROUTES.tasks}>
                  {t("Buka papan", "Open board")}
                </SeeAll>
              }
            />
            <CardContent>
              {result.isPending || !today ? (
                <AgendaLoading />
              ) : result.isError ? (
                <AgendaError retry={() => void result.refetch()} />
              ) : (
                <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-1 2xl:grid-cols-3">
                  {(["active", "in_progress", "done"] as const).map(
                    (status) => {
                      const column = (status === "done" ? done : tasks)
                        .filter(
                          (item) =>
                            item.kind === "task" && item.status === status
                        )
                        .toSorted(
                          (a, b) => (a.priority ?? 3) - (b.priority ?? 3)
                        )
                      const label =
                        status === "active"
                          ? t("Perlu tindakan", "To do")
                          : status === "in_progress"
                            ? t("Sedang berjalan", "In progress")
                            : t("Selesai hari ini", "Done today")
                      return (
                        <section
                          key={status}
                          className="flex flex-col gap-3 rounded-xl bg-secondary/40 p-3"
                          aria-label={label}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="flex items-center gap-2 text-xs font-medium">
                              <span
                                className={cn(
                                  "size-1.5 rounded-full",
                                  status === "done"
                                    ? "bg-success"
                                    : "bg-primary"
                                )}
                              />
                              {label}
                            </h3>
                            <span className="text-xs text-muted-foreground">
                              {column.length}
                            </span>
                          </div>
                          {column.slice(0, 3).map((item) => (
                            <button
                              key={item.id}
                              onClick={() => setEditing(item)}
                              className="flex flex-col gap-3 rounded-lg bg-card p-3 text-left shadow-xs transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring"
                            >
                              <Badge variant="secondary">
                                {status === "done"
                                  ? t("Selesai", "Done")
                                  : (item.priority ?? 3) <= 2
                                    ? t("Prioritas tinggi", "High priority")
                                    : t("Normal", "Normal")}
                              </Badge>
                              <span
                                className={cn(
                                  "text-sm font-medium break-words",
                                  status === "done" &&
                                    "text-muted-foreground line-through"
                                )}
                              >
                                {item.title}
                              </span>
                              {item.body && (
                                <span className="line-clamp-2 text-xs text-muted-foreground">
                                  {item.body}
                                </span>
                              )}
                              <span className="text-xs text-muted-foreground">
                                {item.dueAt
                                  ? displayTime(item.dueAt, zone, locale)
                                  : t("Tanpa tenggat", "No deadline")}
                              </span>
                            </button>
                          ))}
                          {!column.length && (
                            <Empty className="p-3">
                              <EmptyHeader>
                                <EmptyDescription>
                                  {t(
                                    "Belum ada tugas di sini.",
                                    "No tasks here yet."
                                  )}
                                </EmptyDescription>
                              </EmptyHeader>
                            </Empty>
                          )}
                          {column.length > 3 && (
                            <Link
                              className="text-xs text-primary-text underline-offset-4 hover:underline"
                              href={ROUTES.tasks}
                            >
                              {t(
                                `+${column.length - 3} tugas lainnya`,
                                `+${column.length - 3} more tasks`
                              )}
                            </Link>
                          )}
                        </section>
                      )
                    }
                  )}
                </div>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setEditing("task")}
                className="mt-4"
              >
                <PlusIcon data-icon="inline-start" />
                {t("Tambah tugas", "Add task")}
              </Button>
            </CardContent>
          </Card>
          <DashboardNotes zone={zone} />
        </div>
        <aside className="flex min-w-0 flex-col gap-6">
          {today && ready ? (
            <DashboardCalendar
              key={`${zone}:${today}`}
              items={open}
              today={today}
              selectedDay={day}
              zone={zone}
              onEdit={setEditing}
              onSelectDay={(value) => {
                setSelected(value)
                setFilter("all")
              }}
            />
          ) : (
            <Card>
              <CardContent>
                {result.isError ? (
                  <AgendaError retry={() => void result.refetch()} />
                ) : (
                  <AgendaLoading />
                )}
              </CardContent>
            </Card>
          )}
          <Card>
            <Heading
              icon={<CheckCheckIcon className={iconClass} />}
              title={t("Pusat integrasi", "Connections")}
              action={
                <SeeAll href={ROUTES.settings}>{t("Kelola", "Manage")}</SeeAll>
              }
            />
            <CardContent className="flex flex-col gap-5">
              <LinkedChannels />
              <div className="rounded-xl bg-secondary/50 p-4">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <BellRingIcon className="size-4 text-primary-text" />
                  {t("Ritme kamu, waktu kamu", "Your rhythm, your time")}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {t(
                    "Atur jeda pengingat di masing-masing agenda. Pengingat yang ditunda mengikuti jadwal barunya.",
                    "Set advance reminders for each item. Snoozed reminders follow their new schedule."
                  )}
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <Heading
              icon={<UsersIcon className={iconClass} />}
              title={t("Kontak tersimpan", "Saved contacts")}
              action={
                <SeeAll href={ROUTES.contacts}>{t("Semua", "All")}</SeeAll>
              }
            />
            <CardContent>
              {contacts.isPending ? (
                <AgendaLoading />
              ) : contacts.isError ? (
                <AgendaError retry={() => void contacts.refetch()} />
              ) : contacts.data.items.length ? (
                <div className="flex flex-col gap-4">
                  {contacts.data.items.map((contact) => (
                    <Link
                      key={contact.id}
                      href={ROUTES.contacts}
                      className="flex min-w-0 items-center gap-3 rounded-lg p-1 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <Avatar>
                        <AvatarFallback>
                          {contact.title
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((part) => part[0])
                            .join("")
                            .toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="truncate text-sm font-medium">
                          {contact.title}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {contact.contactCompany ??
                            contact.contactEmail ??
                            contact.contactPhone ??
                            t("Kontak pribadi", "Personal contact")}
                        </span>
                      </div>
                      <ArrowRightIcon className="size-4 text-muted-foreground" />
                    </Link>
                  ))}
                </div>
              ) : (
                <Empty className="p-3">
                  <EmptyHeader>
                    <EmptyDescription>
                      {t(
                        "Simpan kontak agar mudah ditemukan lagi.",
                        "Save contacts to find them easily later."
                      )}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
      {editing &&
        (editing === "task" ||
        (typeof editing === "object" && editing.kind === "task") ? (
          <TaskEditor
            key={typeof editing === "string" ? editing : editing.id}
            item={typeof editing === "object" ? editing : undefined}
            zone={zone}
            onClose={() => setEditing(null)}
          />
        ) : typeof editing === "object" && editing.kind === "event" ? (
          <EventEditor
            item={editing}
            day={day}
            zone={zone}
            onClose={() => setEditing(null)}
          />
        ) : (
          <ReminderEditor
            key={typeof editing === "string" ? editing : editing.id}
            item={typeof editing === "object" ? editing : undefined}
            zone={zone}
            onClose={() => setEditing(null)}
          />
        ))}
    </div>
  )
}
