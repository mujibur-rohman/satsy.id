"use client"

import { useRef, useState } from "react"
import { EllipsisIcon, PencilIcon, Trash2Icon } from "lucide-react"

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
import { useI18n } from "@/components/locale-provider"
import { useDeleteItem } from "@/hooks/use-items"
import type { Item } from "@/lib/api/types"
import { cn } from "@/lib/utils"

/** Edit and delete for one event, wherever the event happens to be drawn. */
export function EventActions({
  item,
  onEdit,
  className,
}: {
  item: Item
  onEdit: (item: Item) => void
  className?: string
}) {
  const { t } = useI18n()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const remove = useDeleteItem()

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              ref={trigger}
              variant="text"
              iconOnly
              className={cn("size-11 shrink-0", className)}
              aria-label={t(`Aksi: ${item.title}`, `Actions: ${item.title}`)}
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
              {t("Edit acara", "Edit event")}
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
              {t("Hapus acara", "Delete event")}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog
        open={confirmDelete}
        onOpenChange={(open) => {
          setConfirmDelete(open)
          if (!open) trigger.current?.focus()
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("Hapus acara?", "Delete event?")}
            </AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {item.title}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            {t(
              "Acara akan dihapus dari kalender.",
              "The event will be removed from the calendar."
            )}
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12" disabled={remove.isPending}>
              {t("Batal", "Cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="light"
              color="error"
              className="min-h-12"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(item.id, {
                  onSuccess: () => setConfirmDelete(false),
                })
              }
            >
              {t("Hapus acara", "Delete event")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
