"use client"

import { UnstyledButton } from "@mantine/core"

import { useState, type ReactNode } from "react"
import {
  CalendarClockIcon,
  CheckIcon,
  EllipsisIcon,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/mantine/overlays"
import { Badge, Button } from "@/components/mantine/primitives"
import { useDeleteItem } from "@/hooks/use-items"
import { displayTime } from "@/lib/agenda"
import type { Item, TaskBoardStatus } from "@/lib/api/types"
import { cn } from "@/lib/utils"
import { useI18n } from "@/components/locale-provider"

const destinations: { status: TaskBoardStatus; label: string }[] = [
  { status: "active", label: "Belum dimulai" },
  { status: "in_progress", label: "Dikerjakan" },
  { status: "done", label: "Selesai" },
]

export function TaskCard({
  item,
  zone,
  dragHandle,
  disabled = false,
  onMove,
  onEdit,
}: {
  item: Item
  zone: string
  dragHandle?: ReactNode
  disabled?: boolean
  onMove: (id: string, status: TaskBoardStatus) => void
  onEdit: (item: Item) => void
}) {
  const { locale, t } = useI18n()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const remove = useDeleteItem()
  return (
    <>
      <article
        data-card-id={item.id}
        className={cn(
          "rounded-xl border border-border bg-card p-3 shadow-card"
        )}
      >
        <div className="flex items-start gap-2">
          <div className="flex shrink-0 items-center gap-1">
            {dragHandle}
            <UnstyledButton
              type="button"
              data-complete={item.status === "done"}
              disabled={disabled}
              aria-label={
                item.status === "done"
                  ? t(
                      `Tandai ${item.title} belum dimulai`,
                      `Mark ${item.title} not started`
                    )
                  : t(`Selesaikan ${item.title}`, `Complete ${item.title}`)
              }
              onClick={() =>
                onMove(item.id, item.status === "done" ? "active" : "done")
              }
              className={cn(
                "workspace-task-check flex size-11 shrink-0 items-center justify-center rounded-full border outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                item.status === "done"
                  ? "border-success bg-success text-success-foreground"
                  : "border-border-strong bg-card hover:border-primary"
              )}
            >
              {item.status === "done" && (
                <CheckIcon className="size-4" aria-hidden="true" />
              )}
            </UnstyledButton>
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap gap-1">
              <Badge
                variant={item.priority === 1 ? "filled" : "light"}
                color={item.priority === 1 ? "error" : undefined}
              >
                {priorityLabel(item.priority, locale)}
              </Badge>
              {item.tags.map((tag) => (
                <Badge key={tag} variant="outline" className="max-w-full">
                  <span className="truncate">#{tag}</span>
                </Badge>
              ))}
            </div>
            <h3
              className={cn(
                "font-medium break-words",
                item.status === "done" && "text-muted-foreground line-through"
              )}
            >
              <UnstyledButton
                disabled={disabled}
                onClick={() => onEdit(item)}
                className={cn(
                  "text-left outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
                  item.status === "done" && "line-through"
                )}
              >
                {item.title}
              </UnstyledButton>
            </h3>
            {item.body && (
              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                {item.body}
              </p>
            )}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="text"
                  disabled={disabled}
                  iconOnly
                  className="min-h-11 min-w-11 shrink-0"
                  aria-label={t(
                    `Aksi: ${item.title}`,
                    `Actions: ${item.title}`
                  )}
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
                  {t("Edit tugas", "Edit task")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>
                  {t("Pindahkan ke", "Move to")}
                </DropdownMenuLabel>
                {destinations
                  .filter((entry) => entry.status !== item.status)
                  .map((entry) => (
                    <DropdownMenuItem
                      key={entry.status}
                      className="min-h-12 px-3"
                      onClick={() => onMove(item.id, entry.status)}
                    >
                      {entry.status === "active"
                        ? t("Belum dimulai", "Not started")
                        : entry.status === "in_progress"
                          ? t("Dikerjakan", "In progress")
                          : t("Selesai", "Done")}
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
                  {t("Hapus tugas", "Delete task")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {item.dueAt && (
            <span className="inline-flex items-center gap-1">
              <CalendarClockIcon className="size-3" />
              {displayTime(item.dueAt, zone, locale)}
            </span>
          )}
          {item.status === "done" && item.completedAt && (
            <span>
              {t("Selesai", "Completed")} ·{" "}
              {displayTime(item.completedAt, zone, locale)}
            </span>
          )}
          {!item.dueAt && item.status !== "done" && (
            <span>{t("Tanpa tenggat", "No deadline")}</span>
          )}
        </div>
      </article>
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("Hapus tugas?", "Delete task?")}
            </AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {item.title}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            {t(
              "Tugas akan dihapus dari papan.",
              "The task will be removed from the board."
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
              {t("Hapus tugas", "Delete task")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export function priorityLabel(priority: number | null, locale = "id-ID") {
  if (locale === "en-US")
    return (
      { 1: "Urgent", 2: "High", 3: "Normal", 4: "Low" } as Record<
        number,
        string
      >
    )[priority ?? 3]
  return (
    { 1: "Mendesak", 2: "Tinggi", 3: "Normal", 4: "Rendah" } as Record<
      number,
      string
    >
  )[priority ?? 3]
}
