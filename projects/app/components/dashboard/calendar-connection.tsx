"use client"

import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useI18n } from "@/components/locale-provider"
import {
  useCalendarConnection,
  useDisconnectCalendar,
  useSyncCalendar,
} from "@/hooks/use-calendar-connection"
import { googleCalendarConnectUrl } from "@/lib/api/calendar"
import { messageForUser } from "@/lib/api/error"
import { toast } from "sonner"

export function CalendarConnection() {
  const { t } = useI18n()
  const connection = useCalendarConnection()
  const disconnect = useDisconnectCalendar()
  const sync = useSyncCalendar()

  if (connection.isPending) {
    return <Skeleton className="h-24 w-full rounded-xl" />
  }

  if (connection.isError) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-caption text-destructive-text">
          {t(
            "Status Google Calendar belum bisa dimuat.",
            "Google Calendar status could not be loaded."
          )}
        </p>
        <Button
          type="button"
          variant="outlined"
          onClick={() => void connection.refetch()}
        >
          {t("Coba lagi", "Try again")}
        </Button>
      </div>
    )
  }

  const value = connection.data
  if (!value.available) {
    return (
      <p className="text-caption text-muted-foreground">
        {t(
          "Integrasi belum dikonfigurasi di server.",
          "The integration is not configured on the server yet."
        )}
      </p>
    )
  }

  if (value.connected) {
    return (
      <div className="flex flex-col items-start gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="light">{t("Terhubung", "Connected")}</Badge>
          {value.writeEnabled ? (
            <Badge variant="outline">
              {t("Sinkron dua arah", "Two-way sync")}
            </Badge>
          ) : null}
          <span className="text-sm text-foreground">{value.accountEmail}</span>
        </div>
        <p className="text-caption text-muted-foreground">
          {value.lastSyncedAt
            ? t(
                `Terakhir sinkron ${new Date(value.lastSyncedAt).toLocaleString("id-ID")}.`,
                `Last synced ${new Date(value.lastSyncedAt).toLocaleString("en-US")}.`
              )
            : t(
                "Akun terhubung, tetapi sinkronisasi pertama belum berhasil.",
                "The account is connected, but the first sync has not succeeded yet."
              )}
        </p>
        <div className="flex flex-wrap gap-2">
          {!value.writeEnabled ? (
            <a
              href={googleCalendarConnectUrl("write")}
              className={buttonVariants({ variant: "outlined" })}
            >
              {t("Aktifkan sinkron dua arah", "Enable two-way sync")}
            </a>
          ) : null}
          <Button
            type="button"
            loading={sync.isPending}
            disabled={sync.isPending || disconnect.isPending}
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
          <Button
            type="button"
            variant="outlined"
            loading={disconnect.isPending}
            disabled={sync.isPending || disconnect.isPending}
            onClick={() =>
              disconnect.mutate(undefined, {
                onSuccess: () =>
                  toast.success(
                    t(
                      "Google Calendar sudah diputuskan.",
                      "Google Calendar disconnected."
                    )
                  ),
                onError: (error) => toast.error(messageForUser(error)),
              })
            }
          >
            {t("Putuskan koneksi", "Disconnect")}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-caption text-muted-foreground">
        {value.entitled
          ? t(
              "Satsy hanya meminta izin membaca acara dari kalender utama milikmu.",
              "Satsy only asks to read events from your own primary calendar."
            )
          : t(
              "Sinkron Google Calendar belum ada di paketmu.",
              "Google Calendar sync is not on your plan."
            )}
      </p>
      {value.entitled ? (
        <a
          href={googleCalendarConnectUrl()}
          className={buttonVariants()}
        >
          {t("Hubungkan Google Calendar", "Connect Google Calendar")}
        </a>
      ) : (
        <Button type="button" disabled>
          {t("Hubungkan Google Calendar", "Connect Google Calendar")}
        </Button>
      )}
    </div>
  )
}
