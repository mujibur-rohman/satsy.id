"use client"

import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useCreateItem, useUpdateItem } from "@/hooks/use-items"
import { inputToUtc, localInput } from "@/lib/agenda"
import type { Item } from "@/lib/api/types"

export function TaskEditor({
  item,
  zone,
  onClose,
}: {
  item?: Item
  zone: string
  onClose: () => void
}) {
  const create = useCreateItem()
  const update = useUpdateItem()
  const [title, setTitle] = useState(item?.title ?? "")
  const [body, setBody] = useState(item?.body ?? "")
  const [due, setDue] = useState(() =>
    item?.dueAt ? localInput(new Date(item.dueAt), zone) : ""
  )
  const [priority, setPriority] = useState(item?.priority ?? 3)
  const busy = create.isPending || update.isPending

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    let dueAt: string | null = null
    try {
      dueAt = due ? inputToUtc(due, zone) : null
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Periksa tenggat tugas."
      )
      return
    }
    try {
      const input = { title: title.trim(), body, dueAt, priority }
      if (item) await update.mutateAsync({ id: item.id, ...input })
      else await create.mutateAsync({ kind: "task", sortOrder: 0, ...input })
      onClose()
    } catch {
      // Mutation hooks keep the draft open and present the API error.
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>{item ? "Edit tugas" : "Tugas baru"}</DialogTitle>
          <DialogDescription>
            Tulis hasil yang ingin diselesaikan.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-6">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="task-title">Nama tugas</FieldLabel>
              <Input
                id="task-title"
                autoFocus
                required
                maxLength={500}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Misalnya, kirim revisi proposal"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="task-body">Detail (opsional)</FieldLabel>
              <Textarea
                id="task-body"
                maxLength={20000}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Catatan kecil agar tugas mudah dilanjutkan"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="task-due">Tenggat (opsional)</FieldLabel>
              <Input
                id="task-due"
                type="datetime-local"
                value={due}
                onChange={(event) => setDue(event.target.value)}
              />
              <FieldDescription>Zona waktu: {zone}</FieldDescription>
            </Field>
            <Field>
              <FieldLabel>Prioritas</FieldLabel>
              <ToggleGroup
                variant="outline"
                value={[String(priority)]}
                onValueChange={(value) =>
                  value[0] && setPriority(Number(value[0]))
                }
                className="w-full"
              >
                <ToggleGroupItem value="1" className="min-h-12 flex-1">
                  Mendesak
                </ToggleGroupItem>
                <ToggleGroupItem value="2" className="min-h-12 flex-1">
                  Tinggi
                </ToggleGroupItem>
                <ToggleGroupItem value="3" className="min-h-12 flex-1">
                  Normal
                </ToggleGroupItem>
                <ToggleGroupItem value="4" className="min-h-12 flex-1">
                  Rendah
                </ToggleGroupItem>
              </ToggleGroup>
            </Field>
          </FieldGroup>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="min-h-12"
              disabled={busy}
              onClick={onClose}
            >
              Batal
            </Button>
            <Button
              type="submit"
              className="min-h-12"
              disabled={busy || !title.trim()}
            >
              {busy && <Spinner />}Simpan tugas
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
