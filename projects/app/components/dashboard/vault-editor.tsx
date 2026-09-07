"use client"

import { useEffect, useState } from "react"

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
import {
  useCreateVaultEntry,
  useOpenVaultEntry,
  useUpdateVaultEntry,
} from "@/hooks/use-vault"
import type { VaultEntry } from "@/lib/api/types"

/**
 * Menyunting isi brankas berarti membukanya dulu — dan itu satu-satunya alasan
 * form ini punya state loading sendiri: daftar tidak pernah membawa isi, jadi
 * isinya baru diambil saat dialog ini terbuka.
 */
export function VaultEditor({
  entry,
  onClose,
}: {
  entry?: VaultEntry
  onClose: () => void
}) {
  const create = useCreateVaultEntry()
  const update = useUpdateVaultEntry()
  const open = useOpenVaultEntry()
  const [title, setTitle] = useState(entry?.title ?? "")
  const [content, setContent] = useState("")
  const busy = create.isPending || update.isPending
  const { mutateAsync: openEntry } = open

  useEffect(() => {
    if (!entry) return

    let cancelled = false

    openEntry(entry.id)
      .then((opened) => {
        if (!cancelled) setContent(opened.content)
      })
      .catch(() => onClose())

    return () => {
      cancelled = true
    }
  }, [entry, openEntry, onClose])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const input = { title: title.trim(), content }

    try {
      if (entry) await update.mutateAsync({ id: entry.id, ...input })
      else await create.mutateAsync(input)
      onClose()
    } catch {
      // Hook mutasinya menahan draft dan menampilkan pesan dari API.
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(isOpen) => {
        if (!isOpen && !busy) onClose()
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>
            {entry ? "Edit isi brankas" : "Simpan ke brankas"}
          </DialogTitle>
          <DialogDescription>
            Buat data yang kamu sembunyikan dari orang lain: nomor rekening,
            NIK, kode akses, hasil pemeriksaan.
          </DialogDescription>
        </DialogHeader>

        {entry && open.isPending ? (
          <div className="flex min-h-64 items-center justify-center">
            <Spinner />
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-6">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="vault-title">Judul</FieldLabel>
                <Input
                  id="vault-title"
                  autoFocus
                  required
                  maxLength={500}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Misalnya, Rekening BCA"
                />
                <FieldDescription>
                  Judul tampil di daftar tanpa membuka isinya — jadi jangan
                  taruh rahasianya di sini.
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="vault-body">Isi</FieldLabel>
                <Textarea
                  id="vault-body"
                  required
                  maxLength={20000}
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  placeholder="Nomor, kode, atau catatan yang mau disimpan…"
                  className="min-h-48 resize-y leading-relaxed sm:min-h-64"
                />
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
                disabled={busy || !title.trim() || !content.trim()}
              >
                {busy && <Spinner />}
                Simpan
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
