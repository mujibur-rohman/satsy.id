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
import { useI18n } from "@/components/locale-provider"

export function TaskEditor({
  item,
  zone,
  onClose,
}: {
  item?: Item
  zone: string
  onClose: () => void
}) {
  const { t } = useI18n()
  const create = useCreateItem()
  const update = useUpdateItem()
  const [title, setTitle] = useState(item?.title ?? "")
  const [body, setBody] = useState(item?.body ?? "")
  const [due, setDue] = useState(() =>
    item?.dueAt ? localInput(new Date(item.dueAt), zone) : ""
  )
  const [priority, setPriority] = useState(item?.priority ?? 3)
  const [tags, setTags] = useState(item?.tags.join(", ") ?? "")
  const busy = create.isPending || update.isPending

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    let dueAt: string | null = null
    try {
      dueAt = due ? inputToUtc(due, zone) : null
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("Periksa tenggat tugas.", "Check the task deadline.")
      )
      return
    }
    try {
      const parsedTags = [
        ...new Set(
          tags
            .split(",")
            .map((tag) => tag.trim().replace(/^#/, ""))
            .filter(Boolean)
        ),
      ]
      if (parsedTags.length > 20 || parsedTags.some((tag) => tag.length > 50)) {
        toast.error(
          t(
            "Maksimal 20 tag, masing-masing 50 karakter.",
            "Use at most 20 tags, up to 50 characters each."
          )
        )
        return
      }
      const input = {
        title: title.trim(),
        body,
        dueAt,
        priority,
        tags: parsedTags,
      }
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
          <DialogTitle>
            {item ? t("Edit tugas", "Edit task") : t("Tugas baru", "New task")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Tulis hasil yang ingin diselesaikan.",
              "Describe the outcome you want to complete."
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-6">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="task-title">
                {t("Nama tugas", "Task name")}
              </FieldLabel>
              <Input
                id="task-title"
                autoFocus
                required
                maxLength={500}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={t(
                  "Misalnya, kirim revisi proposal",
                  "For example, send the proposal revision"
                )}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="task-body">
                {t("Detail (opsional)", "Details (optional)")}
              </FieldLabel>
              <Textarea
                id="task-body"
                maxLength={20000}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder={t(
                  "Catatan kecil agar tugas mudah dilanjutkan",
                  "A short note to make the task easy to resume"
                )}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="task-tags">
                {t("Tag (opsional)", "Tags (optional)")}
              </FieldLabel>
              <Input
                id="task-tags"
                value={tags}
                onChange={(event) => setTags(event.target.value)}
                placeholder={t(
                  "Kerja, Pribadi, Desain",
                  "Work, Personal, Design"
                )}
              />
              <FieldDescription>
                {t(
                  "Pisahkan dengan koma. Maksimal 20 tag.",
                  "Separate with commas. Up to 20 tags."
                )}
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="task-due">
                {t("Tenggat (opsional)", "Deadline (optional)")}
              </FieldLabel>
              <Input
                id="task-due"
                type="datetime-local"
                value={due}
                onChange={(event) => setDue(event.target.value)}
              />
              <FieldDescription>
                {t("Zona waktu", "Timezone")}: {zone}
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel>{t("Prioritas", "Priority")}</FieldLabel>
              <ToggleGroup
                variant="outline"
                value={[String(priority)]}
                onValueChange={(value) =>
                  value[0] && setPriority(Number(value[0]))
                }
                className="w-full"
              >
                <ToggleGroupItem value="1" className="min-h-12 flex-1">
                  {t("Mendesak", "Urgent")}
                </ToggleGroupItem>
                <ToggleGroupItem value="2" className="min-h-12 flex-1">
                  {t("Tinggi", "High")}
                </ToggleGroupItem>
                <ToggleGroupItem value="3" className="min-h-12 flex-1">
                  {t("Normal", "Normal")}
                </ToggleGroupItem>
                <ToggleGroupItem value="4" className="min-h-12 flex-1">
                  {t("Rendah", "Low")}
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
              {t("Batal", "Cancel")}
            </Button>
            <Button
              type="submit"
              className="min-h-12"
              disabled={busy || !title.trim()}
            >
              {busy && <Spinner />}
              {t("Simpan tugas", "Save task")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
