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
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { AgendaActionDialog, type AgendaAction } from "./agenda-action-dialog"

export function AgendaActions({
  item,
  zone,
  onEdit,
}: {
  item: Item
  zone: string
  onEdit: (item: Item) => void
}) {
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
          className="w-56 max-w-[calc(100vw-2rem)]"
        >
          <DropdownMenuGroup>
            {!done && (
              <DropdownMenuItem
                className="min-h-12 gap-3 px-3"
                onClick={() => setAction("complete")}
              >
                <CheckIcon />
                Tandai selesai
              </DropdownMenuItem>
            )}
            {!done && item.kind === "reminder" && (
              <>
                <DropdownMenuItem
                  className="min-h-12 gap-3 px-3"
                  onClick={() => setAction("snooze")}
                >
                  <Clock3Icon />
                  Tunda jadwal
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="min-h-12 gap-3 px-3"
                  onClick={() => setAction("advance")}
                >
                  <TimerResetIcon />
                  Majukan jadwal
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="min-h-12 gap-3 px-3"
                  onClick={() => onEdit(item)}
                >
                  <PencilIcon />
                  Edit pengingat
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
                  Hapus pengingat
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
