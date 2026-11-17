"use client"

import { useRef, useState } from "react"
import {
  CheckIcon,
  Clock3Icon,
  EllipsisIcon,
  PencilIcon,
  TimerResetIcon,
  Trash2Icon,
} from "lucide-react"
import type { Item } from "@/lib/api/types"
import { Button } from "@/components/mantine/primitives"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/mantine/overlays"
import { AgendaActionDialog, type AgendaAction } from "./agenda-action-dialog"
import { useI18n } from "@/components/locale-provider"

export function AgendaActions({
  item,
  zone,
  onEdit,
}: {
  item: Item
  zone: string
  onEdit: (item: Item) => void
}) {
  const { t } = useI18n()
  const [action, setAction] = useState<AgendaAction | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const done = item.status === "done"
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              ref={trigger}
              variant="text"
              iconOnly
              className="size-11"
              aria-label={t(`Aksi: ${item.title}`, `Actions: ${item.title}`)}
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
            {!done && (
              <DropdownMenuItem
                className="min-h-12 gap-3 px-3"
                onClick={() => setAction("complete")}
              >
                <CheckIcon />
                {t("Tandai selesai", "Mark done")}
              </DropdownMenuItem>
            )}
            {!done && item.kind === "reminder" && (
              <>
                <DropdownMenuItem
                  className="min-h-12 gap-3 px-3"
                  onClick={() => setAction("snooze")}
                >
                  <Clock3Icon />
                  {t("Tunda jadwal", "Snooze")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="min-h-12 gap-3 px-3"
                  onClick={() => setAction("advance")}
                >
                  <TimerResetIcon />
                  {t("Majukan jadwal", "Move earlier")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="min-h-12 gap-3 px-3"
                  onClick={() => onEdit(item)}
                >
                  <PencilIcon />
                  {t("Edit pengingat", "Edit reminder")}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuGroup>
          {item.kind === "reminder" && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  variant="destructive"
                  className="min-h-12 gap-3 px-3"
                  onClick={() => setAction("delete")}
                >
                  <Trash2Icon />
                  {t("Hapus pengingat", "Delete reminder")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {action && (
        <AgendaActionDialog
          item={item}
          zone={zone}
          action={action}
          onClose={() => {
            setAction(null)
            trigger.current?.focus()
          }}
        />
      )}
    </>
  )
}
