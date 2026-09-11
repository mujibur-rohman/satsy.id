"use client"

import { useState } from "react"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"

/**
 * Satu dialog untuk tiga hal yang bentuknya sama: bikin folder, ganti nama
 * folder, ganti nama file. Ketiganya satu kolom teks dan satu tombol, dan
 * membuat tiga komponen untuk itu berarti tiga tempat yang bisa berbeda
 * perilakunya tanpa alasan.
 */
export function NameDialog({
  title,
  description,
  label,
  placeholder,
  initial = "",
  submitLabel,
  busy,
  onSubmit,
  onClose,
}: {
  title: string
  description: string
  label: string
  placeholder?: string
  initial?: string
  submitLabel: string
  busy: boolean
  onSubmit: (name: string) => Promise<unknown>
  onClose: () => void
}) {
  const { t } = useI18n()
  const [name, setName] = useState(initial)
  const trimmed = name.trim()

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!trimmed || busy) return

    try {
      await onSubmit(trimmed)
      onClose()
    } catch {
      // Hook mutasi menahan dialognya tetap terbuka dan menampilkan pesan API.
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-6">
          <Field>
            <FieldLabel htmlFor="name-dialog-input">{label}</FieldLabel>
            <Input
              id="name-dialog-input"
              autoFocus
              required
              maxLength={200}
              value={name}
              placeholder={placeholder}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
              {t("Batal", "Cancel")}
            </Button>
            <Button type="submit" disabled={busy || !trimmed}>
              {busy ? <Spinner /> : null}
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
