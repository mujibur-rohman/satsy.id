"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { useCreateItem, useUpdateItem } from "@/hooks/use-items"
import type { Item } from "@/lib/api/types"
import { useI18n } from "@/components/locale-provider"

export function ContactEditor({
  contact,
  onClose,
}: {
  contact?: Item
  onClose: () => void
}) {
  const { t } = useI18n()
  const create = useCreateItem()
  const update = useUpdateItem()
  const [name, setName] = useState(contact?.title ?? "")
  const [company, setCompany] = useState(contact?.contactCompany ?? "")
  const [email, setEmail] = useState(contact?.contactEmail ?? "")
  const [phone, setPhone] = useState(contact?.contactPhone ?? "")
  const [notes, setNotes] = useState(contact?.body ?? "")
  const busy = create.isPending || update.isPending

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const input = {
      title: name.trim(),
      contactCompany: company.trim() || null,
      contactEmail: email.trim() || null,
      contactPhone: phone.trim() || null,
      body: notes.trim() || null,
    }

    try {
      if (contact) await update.mutateAsync({ id: contact.id, ...input })
      else await create.mutateAsync({ kind: "contact", ...input })
      onClose()
    } catch {
      // Mutation hooks show the API error and keep the form available.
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
            {contact
              ? t("Edit kontak", "Edit contact")
              : t("Kontak baru", "New contact")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Simpan detail yang membantu Satsy mengenali orang ini.",
              "Save details that help Satsy recognize this person."
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-6">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="contact-name">
                {t("Nama", "Name")}
              </FieldLabel>
              <Input
                id="contact-name"
                autoFocus
                required
                maxLength={500}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t(
                  "Misalnya, Rina Pratama",
                  "For example, Rina Pratama"
                )}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="contact-company">
                {t("Perusahaan atau organisasi", "Company or organization")}
              </FieldLabel>
              <Input
                id="contact-company"
                maxLength={200}
                value={company}
                onChange={(event) => setCompany(event.target.value)}
                placeholder={t("Opsional", "Optional")}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="contact-phone">
                  {t("Nomor telepon", "Phone number")}
                </FieldLabel>
                <Input
                  id="contact-phone"
                  type="tel"
                  inputMode="tel"
                  maxLength={50}
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="+62 812 3456 7890"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="contact-email">Email</FieldLabel>
                <Input
                  id="contact-email"
                  type="email"
                  maxLength={320}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="rina@contoh.com"
                />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="contact-notes">
                {t("Catatan", "Notes")}
              </FieldLabel>
              <Textarea
                id="contact-notes"
                maxLength={20000}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder={t(
                  "Peran, konteks hubungan, atau hal penting lainnya",
                  "Role, relationship context, or other important details"
                )}
                className="min-h-28 resize-y"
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
              {t("Batal", "Cancel")}
            </Button>
            <Button
              type="submit"
              className="min-h-12"
              disabled={busy || !name.trim()}
            >
              {busy && <Spinner />}
              {t("Simpan kontak", "Save contact")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
