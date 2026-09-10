"use client"

import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import type { Item } from "@/lib/api/types"
import { itemsApi } from "@/lib/api/items"
import { messageForUser } from "@/lib/api/error"
import { displayTime, scheduledAt } from "@/lib/agenda"
import { queryKeys } from "@/lib/query/keys"
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Spinner } from "@/components/ui/spinner"
import { useI18n } from "@/components/locale-provider"

export type AgendaAction = "complete" | "snooze" | "advance" | "delete"
const labels = {
  complete: "Tandai selesai",
  snooze: "Tunda jadwal",
  advance: "Majukan jadwal",
  delete: "Hapus pengingat",
}

export function AgendaActionDialog({
  item,
  zone,
  action,
  onClose,
}: {
  item: Item
  zone: string
  action: AgendaAction
  onClose: () => void
}) {
  const { locale, t } = useI18n()
  const client = useQueryClient()
  const [minutes, setMinutes] = useState(15)
  const [openedAt] = useState(() => Date.now())
  const [error, setError] = useState<string | null>(null)
  const time = scheduledAt(item)
  const shifting = action === "snooze" || action === "advance"
  const current = time ? Date.parse(time) : openedAt
  const target =
    action === "advance"
      ? current - minutes * 60000
      : Math.max(current, openedAt) + minutes * 60000
  const cannotAdvance = action === "advance" && (!time || target <= openedAt)
  const mutation = useMutation({
    mutationFn: async () => {
      if (shifting && (cannotAdvance || target <= Date.now()))
        throw new Error(
          t(
            "Jadwal harus setelah waktu sekarang. Pilih durasi lain atau batalkan.",
            "The new time must be in the future. Choose another duration or cancel."
          )
        )
      if (action === "complete") return itemsApi.complete(item.id)
      if (action === "delete") return itemsApi.remove(item.id)
      if (action === "snooze")
        return itemsApi.snooze(item.id, new Date(target).toISOString())
      return itemsApi.update(item.id, { dueAt: new Date(target).toISOString() })
    },
    onSuccess: async () => {
      if (action === "delete")
        toast(t("Pengingat dihapus", "Reminder deleted"), {
          action: {
            label: t("Urungkan", "Undo"),
            onClick: async () => {
              try {
                await itemsApi.restore(item.id)
                await client.invalidateQueries({
                  queryKey: queryKeys.items.all,
                })
              } catch (error) {
                toast.error(messageForUser(error))
              }
            },
          },
        })
      else
        toast.success(
          {
            complete: item.recurrence
              ? t(
                  "Selesai. Jadwal berikutnya disiapkan.",
                  "Done. The next occurrence is ready."
                )
              : t("Ditandai selesai", "Marked done"),
            snooze: t("Pengingat ditunda", "Reminder snoozed"),
            advance: t("Jadwal dimajukan", "Schedule moved earlier"),
          }[action]
        )
      onClose()
      await client.invalidateQueries({ queryKey: queryKeys.items.all })
    },
    onError: (error) =>
      setError(
        error instanceof Error && !("status" in error)
          ? error.message
          : messageForUser(error)
      ),
  })
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose()
      }}
    >
      <AlertDialogContent className="max-h-[85dvh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t(
              labels[action],
              (
                {
                  complete: "Mark done",
                  snooze: "Snooze",
                  advance: "Move earlier",
                  delete: "Delete reminder",
                } as Record<AgendaAction, string>
              )[action]
            )}
            ?
          </AlertDialogTitle>
          <AlertDialogDescription className="w-full break-words">
            {item.title}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {shifting ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              {action === "advance"
                ? t(
                    "Ingatkan lebih awal dari jadwal saat ini.",
                    "Remind me earlier than the current schedule."
                  )
                : t(
                    "Geser dari jadwal saat ini, atau dari sekarang jika sudah lewat.",
                    "Move from the current schedule, or from now if it has passed."
                  )}
            </p>
            <ToggleGroup
              aria-label={t(
                "Durasi perubahan jadwal",
                "Schedule change duration"
              )}
              variant="outline"
              value={[String(minutes)]}
              onValueChange={(value) => {
                if (value.length) {
                  setMinutes(Number(value[0]))
                  setError(null)
                }
              }}
              disabled={mutation.isPending}
              className="w-full"
            >
              {[15, 30, 60].map((value) => (
                <ToggleGroupItem
                  key={value}
                  value={String(value)}
                  className="min-h-12 flex-1"
                >
                  {value === 60
                    ? t("1 jam", "1 hour")
                    : t(`${value} menit`, `${value} minutes`)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <dl className="flex flex-col gap-3 rounded-xl bg-secondary p-4 text-sm">
              <div>
                <dt className="text-muted-foreground">
                  {t("Jadwal sekarang", "Current schedule")}
                </dt>
                <dd className="mt-1">
                  {time
                    ? displayTime(time, zone, locale)
                    : t("Tanpa jadwal", "Unscheduled")}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  {t("Jadwal baru", "New schedule")}
                </dt>
                <dd className="mt-1 font-medium" aria-live="polite">
                  {cannotAdvance
                    ? t(
                        "Tidak tersedia — waktunya sudah lewat",
                        "Unavailable — that time has passed"
                      )
                    : displayTime(new Date(target).toISOString(), zone, locale)}
                </dd>
              </div>
            </dl>
            <p className="text-xs text-muted-foreground">
              {zone}
              {item.recurrence && action === "advance"
                ? t(
                    " · Jadwal berulang selanjutnya mengikuti waktu baru.",
                    " · The next recurring reminder follows the new time."
                  )
                : ""}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {action === "delete"
              ? t(
                  "Pengingat akan dihapus dari daftar. Kamu masih bisa mengurungkannya setelah dihapus.",
                  "The reminder will be removed. You can undo it immediately afterward."
                )
              : item.recurrence
                ? t(
                    "Jadwal ini ditandai selesai dan pengingat berulang maju ke jadwal berikutnya.",
                    "This occurrence will be completed and the recurring reminder moves to the next one."
                  )
                : t(
                    "Item ini akan ditandai selesai dan keluar dari agenda aktif.",
                    "This item will be marked done and leave the active agenda."
                  )}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive-text">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel
            autoFocus
            disabled={mutation.isPending}
            className="min-h-12"
          >
            {t("Batal", "Cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            variant={action === "delete" ? "destructive" : "default"}
            disabled={mutation.isPending || cannotAdvance}
            onClick={() => mutation.mutate()}
            className="min-h-12"
          >
            {mutation.isPending && <Spinner />}
            {t(
              labels[action],
              (
                {
                  complete: "Mark done",
                  snooze: "Snooze",
                  advance: "Move earlier",
                  delete: "Delete reminder",
                } as Record<AgendaAction, string>
              )[action]
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
