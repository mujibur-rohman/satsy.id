"use client"

import { useState } from "react"
import {
  CalendarClockIcon,
  EllipsisIcon,
  GripVerticalIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react"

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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useDeleteItem } from "@/hooks/use-items"
import { displayTime } from "@/lib/agenda"
import type { Item, TaskBoardStatus } from "@/lib/api/types"
import { cn } from "@/lib/utils"

const destinations: { status: TaskBoardStatus; label: string }[] = [
  { status: "active", label: "Belum dimulai" },
  { status: "in_progress", label: "Dikerjakan" },
  { status: "done", label: "Selesai" },
]

export function TaskCard({
  item,
  zone,
  dragging,
  onPointerStart,
  onPointerMove,
  onPointerEnd,
  onMove,
  onEdit,
}: {
  item: Item
  zone: string
  dragging: boolean
  onPointerStart: (event: React.PointerEvent, id: string) => void
  onPointerMove: (event: React.PointerEvent, id: string) => void
  onPointerEnd: (event: React.PointerEvent, id: string) => void
  onMove: (id: string, status: TaskBoardStatus) => void
  onEdit: (item: Item) => void
}) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const remove = useDeleteItem()
  return (
    <>
      <article
        data-card-id={item.id}
        className={cn(
          "rounded-xl border border-border bg-card p-4 shadow-card",
          dragging && "opacity-50 ring-2 ring-ring"
        )}
      >
        <div className="flex items-start gap-2">
          <button
            aria-label={`Seret tugas: ${item.title}`}
            className="-ml-2 flex size-11 shrink-0 touch-none items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            onPointerDown={(event) => onPointerStart(event, item.id)}
            onPointerMove={(event) => onPointerMove(event, item.id)}
            onPointerUp={(event) => onPointerEnd(event, item.id)}
            onPointerCancel={(event) => onPointerEnd(event, item.id)}
          >
            <GripVerticalIcon className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h3 className="font-medium break-words">{item.title}</h3>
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
                  className="size-11 shrink-0"
                  aria-label={`Aksi: ${item.title}`}
                />
              }
            >
              <EllipsisIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-56 max-w-[calc(100vw-2rem)]"
            >
              <DropdownMenuGroup>
                <DropdownMenuItem
                  className="min-h-12 gap-3 px-3"
                  onClick={() => onEdit(item)}
                >
                  <PencilIcon />
                  Edit tugas
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>Pindahkan ke</DropdownMenuLabel>
                {destinations
                  .filter((entry) => entry.status !== item.status)
                  .map((entry) => (
                    <DropdownMenuItem
                      key={entry.status}
                      className="min-h-12 px-3"
                      onClick={() => onMove(item.id, entry.status)}
                    >
                      {entry.label}
                    </DropdownMenuItem>
                  ))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  variant="destructive"
                  className="min-h-12 gap-3 px-3"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2Icon />
                  Hapus tugas
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant={item.priority === 1 ? "default" : "secondary"}>
            {priorityLabel(item.priority)}
          </Badge>
          {item.dueAt && (
            <span className="inline-flex items-center gap-1">
              <CalendarClockIcon className="size-3" />
              {displayTime(item.dueAt, zone)}
            </span>
          )}
        </div>
      </article>
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus tugas?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {item.title}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            Tugas akan dihapus dari papan.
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
              Hapus tugas
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function priorityLabel(priority: number | null) {
  return (
    { 1: "Mendesak", 2: "Tinggi", 3: "Normal", 4: "Rendah" } as Record<
      number,
      string
    >
  )[priority ?? 3]
}
