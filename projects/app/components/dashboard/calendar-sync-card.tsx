"use client"

import { UI_FEATURES } from "@/lib/ui-features"

import { CalendarSyncIcon, RefreshCwIcon } from "lucide-react"
import { toast } from "@/components/mantine/notifications"

import {
  Badge,
  Button,
  buttonVariants,
  Skeleton,
} from "@/components/mantine/primitives"
import { useI18n } from "@/components/locale-provider"
import {
  useCalendarConnection,
  useSyncCalendar,
} from "@/hooks/use-calendar-connection"
import { googleCalendarConnectUrl } from "@/lib/api/calendar"
import { messageForUser } from "@/lib/api/error"

/**
 * Where the calendar's contents come from, next to the calendar itself.
 *
 * Settings owns connecting and disconnecting; this is the read-out a person
 * wants while looking at a grid that may or may not be current.
 */
export function CalendarSyncCard() {
  return UI_FEATURES.googleCalendar ? <CalendarSyncCardContent /> : null
}

function CalendarSyncCardContent() {
  const { locale, t } = useI18n()
  const connection = useCalendarConnection()
  const sync = useSyncCalendar()

  if (connection.isPending)
    return <Skeleton className="h-32 w-full rounded-xl" />
  if (connection.isError || !connection.data?.available) return null

  const value = connection.data

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-h3">
          <CalendarSyncIcon className="size-5 text-mint" aria-hidden="true" />
          {t("Sinkronisasi", "Sync")}
        </h2>
        {value.connected ? (
          <Badge variant="light">
            {value.writeEnabled
              ? t("Dua arah", "Two-way")
              : t("Baca saja", "Read only")}
          </Badge>
        ) : (
          <Badge variant="outline">{t("Belum aktif", "Not connected")}</Badge>
        )}
      </div>

      {value.connected ? (
        <>
          <p className="mt-3 text-caption break-words text-muted-foreground">
            {value.accountEmail}
          </p>
          <p className="mt-1 text-caption text-muted-foreground">
            {value.lastSyncedAt
              ? t(
                  `Terakhir sinkron ${new Date(value.lastSyncedAt).toLocaleString(locale)}.`,
                  `Last synced ${new Date(value.lastSyncedAt).toLocaleString(locale)}.`
                )
              : t(
                  "Sinkronisasi pertama belum selesai.",
                  "The first sync has not finished yet."
                )}
          </p>
          <Button
            type="button"
            variant="outlined"
            className="mt-3 min-h-11 w-full"
            loading={sync.isPending}
            leftIcon={<RefreshCwIcon className="size-4" />}
            disabled={sync.isPending}
            onClick={() =>
              sync.mutate(undefined, {
                onSuccess: (result) =>
                  toast.success(
                    t(
                      `${result.created + result.updated} acara disinkronkan.`,
                      `${result.created + result.updated} events synced.`
                    )
                  ),
                onError: (error) => toast.error(messageForUser(error)),
              })
            }
          >
            {t("Sinkronkan sekarang", "Sync now")}
          </Button>
        </>
      ) : (
        <>
          <p className="mt-3 text-caption text-muted-foreground">
            {value.entitled
              ? t(
                  "Hubungkan Google Calendar supaya jadwal kantor ikut muncul di sini.",
                  "Connect Google Calendar so work meetings show up here too."
                )
              : t(
                  "Sinkron Google Calendar belum ada di paketmu.",
                  "Google Calendar sync is not on your plan."
                )}
          </p>
          {value.entitled ? (
            <a
              href={googleCalendarConnectUrl()}
              className={buttonVariants({
                variant: "outlined",
                className: "mt-3 min-h-11 w-full",
              })}
            >
              {t("Hubungkan Google Calendar", "Connect Google Calendar")}
            </a>
          ) : (
            <Button
              type="button"
              variant="outlined"
              className="mt-3 min-h-11 w-full"
              disabled
            >
              {t("Hubungkan Google Calendar", "Connect Google Calendar")}
            </Button>
          )}
        </>
      )}
    </section>
  )
}
