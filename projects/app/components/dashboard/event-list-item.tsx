"use client"

import { useState } from "react"
import { Clock3Icon, EllipsisIcon, PencilIcon, Trash2Icon } from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useDeleteItem } from "@/hooks/use-items"
import { displayTime } from "@/lib/agenda"
import type { Item } from "@/lib/api/types"

export function EventListItem({
  item,
  zone,
  onEdit,
}: {
  item: Item
  zone: string
  onEdit: (item: Item) => void
}) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const remove = useDeleteItem()
  const start = item.allDay
    ? "Sepanjang hari"
    : item.dueAt
      ? displayTime(item.dueAt, zone).split(", ").at(-1)
      : "Tanpa waktu"
  const end =
    !item.allDay && item.endsAt
      ? displayTime(item.endsAt, zone).split(", ").at(-1)
      : null

  return (
    <>
      <li className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-start gap-3 rounded-xl p-3 hover:bg-muted/40 sm:p-4">
        <span className="flex size-11 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
          <Clock3Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-medium break-words">{item.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {start}
            {end && ` – ${end}`}
          </p>
          {item.body && (
            <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
              {item.body}
            </p>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={`Aksi: ${item.title}`}
              />
            }
          >
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-48 max-w-[calc(100vw-2rem)]"
          >
            <DropdownMenuGroup>
              <DropdownMenuItem
                className="min-h-12 gap-3 px-3"
                onClick={() => onEdit(item)}
              >
                <PencilIcon />
                Edit acara
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                variant="destructive"
                className="min-h-12 gap-3 px-3"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2Icon />
                Hapus acara
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </li>
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus acara?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {item.title}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            Acara akan dihapus dari kalender.
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12" disabled={remove.isPending}>
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="min-h-12"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(item.id, {
                  onSuccess: () => setConfirmDelete(false),
                })
              }
            >
              Hapus acara
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
