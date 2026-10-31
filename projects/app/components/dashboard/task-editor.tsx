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
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { DateTimePicker } from "./date-time-picker"
import { useCreateItem, useUpdateItem } from "@/hooks/use-items"
import { inputToUtc, localInput } from "@/lib/agenda"
import { MAX_TAGS, MAX_TAG_LENGTH, parseTags } from "@/lib/tags"
import type { Item, TaskBoardStatus } from "@/lib/api/types"
import { useI18n } from "@/components/locale-provider"

export function TaskEditor({
  item,
  initialStatus = "active",
  zone,
  onClose,
}: {
  item?: Item
  initialStatus?: TaskBoardStatus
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
      const parsedTags = parseTags(tags)
      if (!parsedTags) {
        toast.error(
          t(
            `Maksimal ${MAX_TAGS} tag, masing-masing ${MAX_TAG_LENGTH} karakter.`,
            `Use at most ${MAX_TAGS} tags, up to ${MAX_TAG_LENGTH} characters each.`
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
      else {
        const created = await create.mutateAsync({
          kind: "task",
          sortOrder: 0,
          ...input,
        })
        if (initialStatus !== "active") {
          try {
            await update.mutateAsync({ id: created.id, status: initialStatus })
          } catch {
            // The task was created in "Belum dimulai"; the mutation reports why moving it failed.
          }
        }
      }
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
        mobileLayout="sheet"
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
              <DateTimePicker
                id="task-due"
                value={due}
                onChange={setDue}
                placeholder={t("Tanpa tenggat", "No deadline")}
                clearable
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
          <div
            data-slot="editor-actions"
            className="grid grid-cols-2 gap-2 sm:flex sm:justify-end"
          >
            <Button
              type="button"
              variant="outlined"
              className="min-h-12"
              disabled={busy}
              onClick={onClose}
            >
              {t("Batal", "Cancel")}
            </Button>
            <Button
              type="submit"
              className="min-h-12"
              loading={busy}
              disabled={busy || !title.trim()}
            >
              {t("Simpan tugas", "Save task")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
