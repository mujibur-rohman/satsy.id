"use client"

import { useState } from "react"
import {
  Building2Icon,
  EllipsisIcon,
  MailIcon,
  PencilIcon,
  PhoneIcon,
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
import {
  CompoundAvatar,
  CompoundAvatarFallback,
} from "@/components/ui/compound-avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useDeleteItem } from "@/hooks/use-items"
import type { Item } from "@/lib/api/types"
import { useI18n } from "@/components/locale-provider"

export function ContactCard({
  contact,
  onEdit,
}: {
  contact: Item
  onEdit: (contact: Item) => void
}) {
  const { t } = useI18n()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const remove = useDeleteItem()
  const initials = contact.title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toLocaleUpperCase("id-ID"))
    .join("")

  return (
    <>
      <article className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <CompoundAvatar className="size-12" aria-hidden="true">
            <CompoundAvatarFallback className="bg-secondary font-medium text-secondary-foreground">
              {initials || "?"}
            </CompoundAvatarFallback>
          </CompoundAvatar>
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 className="truncate font-medium">{contact.title}</h2>
            {contact.contactCompany && (
              <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-muted-foreground">
                <Building2Icon className="size-3.5 shrink-0" />
                <span className="truncate">{contact.contactCompany}</span>
              </p>
            )}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="text"
                  iconOnly
                  className="-mt-1 size-11 shrink-0"
                  aria-label={t(
                    `Aksi: ${contact.title}`,
                    `Actions: ${contact.title}`
                  )}
                />
              }
            >
              <EllipsisIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-52 max-w-[calc(100vw-2rem)]"
            >
              <DropdownMenuGroup>
                <DropdownMenuItem
                  className="min-h-12 gap-3 px-3"
                  onClick={() => onEdit(contact)}
                >
                  <PencilIcon />
                  {t("Edit kontak", "Edit contact")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  variant="destructive"
                  className="min-h-12 gap-3 px-3"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2Icon />
                  {t("Hapus kontak", "Delete contact")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="mt-5 flex flex-col gap-1 border-t border-border pt-4">
          {contact.contactPhone && (
            <a
              href={`tel:${contact.contactPhone}`}
              className="flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <PhoneIcon className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{contact.contactPhone}</span>
            </a>
          )}
          {contact.contactEmail && (
            <a
              href={`mailto:${contact.contactEmail}`}
              className="flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <MailIcon className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{contact.contactEmail}</span>
            </a>
          )}
          {!contact.contactPhone && !contact.contactEmail && (
            <p className="flex min-h-11 items-center px-2 text-sm text-faint-foreground">
              {t("Belum ada detail kontak.", "No contact details yet.")}
            </p>
          )}
        </div>

        {contact.body && (
          <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
            {contact.body}
          </p>
        )}
        {contact.tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {contact.tags.slice(0, 4).map((tag) => (
              <Badge key={tag} variant="light">
                {tag}
              </Badge>
            ))}
          </div>
        )}
      </article>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("Hapus kontak?", "Delete contact?")}
            </AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {contact.title}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            {t(
              "Kontak akan dihapus dari daftar. Pengingat yang pernah menyebutnya tetap tersimpan.",
              "The contact will be removed. Existing reminders that mention them will stay."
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
                remove.mutate(contact.id, {
                  onSuccess: () => setConfirmDelete(false),
                })
              }
            >
              {t("Hapus kontak", "Delete contact")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
