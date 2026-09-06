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
          "Jadwal harus setelah waktu sekarang. Pilih durasi lain atau batalkan."
        )
      if (action === "complete") return itemsApi.complete(item.id)
      if (action === "delete") return itemsApi.remove(item.id)
      if (action === "snooze")
        return itemsApi.snooze(item.id, new Date(target).toISOString())
      return itemsApi.update(item.id, { dueAt: new Date(target).toISOString() })
    },
    onSuccess: async () => {
      if (action === "delete")
        toast("Pengingat dihapus", {
          action: {
            label: "Urungkan",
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
              ? "Selesai. Jadwal berikutnya disiapkan."
              : "Ditandai selesai",
            snooze: "Pengingat ditunda",
            advance: "Jadwal dimajukan",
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
          <AlertDialogTitle>{labels[action]}?</AlertDialogTitle>
          <AlertDialogDescription className="w-full break-words">
            {item.title}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {shifting ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              {action === "advance"
                ? "Ingatkan lebih awal dari jadwal saat ini."
                : "Geser dari jadwal saat ini, atau dari sekarang jika sudah lewat."}
            </p>
            <ToggleGroup
              aria-label="Durasi perubahan jadwal"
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
                  {value === 60 ? "1 jam" : `${value} menit`}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <dl className="flex flex-col gap-3 rounded-xl bg-muted p-4 text-sm">
              <div>
                <dt className="text-muted-foreground">Jadwal sekarang</dt>
                <dd className="mt-1">
                  {time ? displayTime(time, zone) : "Tanpa jadwal"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Jadwal baru</dt>
                <dd className="mt-1 font-medium" aria-live="polite">
                  {cannotAdvance
                    ? "Tidak tersedia — waktunya sudah lewat"
                    : displayTime(new Date(target).toISOString(), zone)}
                </dd>
              </div>
            </dl>
            <p className="text-xs text-muted-foreground">
              {zone}
              {item.recurrence && action === "advance"
                ? " · Jadwal berulang selanjutnya mengikuti waktu baru."
                : ""}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {action === "delete"
              ? "Pengingat akan dihapus dari daftar. Kamu masih bisa mengurungkannya setelah dihapus."
              : item.recurrence
                ? "Jadwal ini ditandai selesai dan pengingat berulang maju ke jadwal berikutnya."
                : "Item ini akan ditandai selesai dan keluar dari agenda aktif."}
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
            Batal
          </AlertDialogCancel>
          <AlertDialogAction
            variant={action === "delete" ? "destructive" : "default"}
            disabled={mutation.isPending || cannotAdvance}
            onClick={() => mutation.mutate()}
            className="min-h-12"
          >
            {mutation.isPending && <Spinner />}
            {labels[action]}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
