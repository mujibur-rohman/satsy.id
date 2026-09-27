"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useState } from "react"
import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { useSession } from "@/hooks/use-session"
import { groupsApi, type Group, type GroupActivation } from "@/lib/api/groups"
import { ROUTES } from "@/lib/routes"

export function SettingsGroupsView() {
  const { t } = useI18n()
  const { user } = useSession()
  const client = useQueryClient()
  const groups = useQuery({ queryKey: ["groups"], queryFn: groupsApi.list })
  const [activation, setActivation] = useState<GroupActivation | null>(null)
  const [channel, setChannel] = useState<"telegram" | "whatsapp">("telegram")
  const [error, setError] = useState("")
  const create = useMutation({
    mutationFn: () => groupsApi.activation(channel),
    onSuccess: (value) => {
      setActivation(value)
      setError("")
    },
    onError: (reason) =>
      setError(
        reason instanceof Error
          ? reason.message
          : t("Gagal membuat kode.", "Could not create a code.")
      ),
  })
  const leave = useMutation({
    mutationFn: groupsApi.leave,
    onSuccess: () => void client.invalidateQueries({ queryKey: ["groups"] }),
    onError: (reason) =>
      setError(
        reason instanceof Error
          ? reason.message
          : t("Gagal keluar dari grup.", "Could not leave the group.")
      ),
  })

  if (groups.isPending)
    return <Skeleton className="h-80 w-full max-w-3xl rounded-xl" />
  if (groups.isError)
    return (
      <p className="text-body text-destructive-text">
        {t("Daftar grup belum bisa dimuat.", "Groups could not be loaded.")}
      </p>
    )

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <Card>
        <CardHeader>
          <CardTitle className="text-h3">
            {t("Hubungkan grup", "Connect a group")}
          </CardTitle>
          <CardDescription>
            {t(
              "Admin grup dengan paket Max mengaktifkan Satsy. Semua anggota boleh memanggilnya; penggunaan dipotong dari energy pemilik grup.",
              "A group admin on Max activates Satsy. Any member can call it; usage counts against the group owner's energy."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex gap-2">
            <Button
              type="button"
              variant={channel === "telegram" ? "filled" : "outlined"}
              onClick={() => {
                setChannel("telegram")
                setActivation(null)
                setError("")
              }}
            >
              Telegram
            </Button>
            <Button
              type="button"
              variant={channel === "whatsapp" ? "filled" : "outlined"}
              onClick={() => {
                setChannel("whatsapp")
                setActivation(null)
                setError("")
              }}
            >
              WhatsApp
            </Button>
          </div>
          {user?.plan === "max" ? (
            <Button
              type="button"
              onClick={() => create.mutate()}
              loading={create.isPending}
              disabled={create.isPending}
              className="self-start"
            >
              {t("Buat kode aktivasi", "Create activation code")}
            </Button>
          ) : (
            <p className="text-body text-muted-foreground">
              {t(
                "Aktivasi grup tersedia di Max.",
                "Group activation is available on Max."
              )}{" "}
              <Link
                href={ROUTES.subscription}
                className="underline underline-offset-4"
              >
                {t("Lihat paket", "View plans")}
              </Link>
            </p>
          )}
          {activation ? (
            <div className="rounded-xl border border-border p-4">
              <p className="text-label">
                {t("Kode berlaku 10 menit", "Code valid for 10 minutes")}
              </p>
              <p className="mt-2 font-mono text-xl tracking-widest text-foreground">
                {activation.code}
              </p>
              <ol className="mt-4 list-inside list-decimal space-y-1 text-body text-muted-foreground">
                <li>
                  {activation.botUrl ? (
                    <a
                      href={activation.botUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-4"
                    >
                      {t(
                        "Tambahkan Satsy ke grup Telegram",
                        "Add Satsy to the Telegram group"
                      )}
                    </a>
                  ) : (
                    t(
                      `Tambahkan nomor ${activation.botContact ?? "Satsy"} ke grup WhatsApp sebagai anggota.`,
                      `Add ${activation.botContact ?? "Satsy"} to your WhatsApp group as a member.`
                    )
                  )}
                </li>
                <li>
                  {t(
                    "Sebagai admin, kirim perintah ini di grup:",
                    "As an admin, send this command in the group:"
                  )}{" "}
                  <code className="font-mono text-foreground">
                    /sambunggrup {activation.code}
                  </code>
                </li>
              </ol>
              <p className="mt-3 text-caption text-muted-foreground">
                {t(
                  "Jangan kirim kode penautan akun pribadi di grup.",
                  "Do not send a private account linking code in the group."
                )}
              </p>
            </div>
          ) : null}
          {error ? (
            <p role="alert" className="text-body text-destructive-text">
              {error}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-h3">
              {t("Grup saya", "My groups")}
            </CardTitle>
            <Button
              type="button"
              variant="text"
              onClick={() => void groups.refetch()}
            >
              {t("Perbarui", "Refresh")}
            </Button>
          </div>
          <CardDescription>
            {t(
              "Item grup terpisah dari pengingat dan tugas pribadi.",
              "Group items stay separate from personal reminders and tasks."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {groups.data.length === 0 ? (
            <p className="text-body text-muted-foreground">
              {t("Belum ada grup yang terhubung.", "No groups connected yet.")}
            </p>
          ) : null}
          {groups.data.map((group) => (
            <GroupEntry
              key={group.id}
              group={group}
              onLeave={() => {
                if (
                  window.confirm(
                    t(
                      "Keluarkan Satsy dari grup ini?",
                      "Remove Satsy from this group?"
                    )
                  )
                )
                  leave.mutate(group.id)
              }}
            />
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

function GroupEntry({ group, onLeave }: { group: Group; onLeave: () => void }) {
  const { t, locale } = useI18n()
  const [open, setOpen] = useState(false)
  const items = useQuery({
    queryKey: ["groups", group.id, "items"],
    queryFn: () => groupsApi.items(group.id),
    enabled: open,
  })
  return (
    <div className="rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-label text-foreground">
            {group.title ||
              (group.channel === "telegram"
                ? t("Grup Telegram", "Telegram group")
                : t("Grup WhatsApp", "WhatsApp group"))}
          </p>
          <p className="text-caption text-muted-foreground">
            {group.status === "active"
              ? t("Aktif", "Active")
              : t("Terputus", "Disconnected")}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outlined"
            onClick={() => setOpen(!open)}
          >
            {open
              ? t("Tutup item", "Hide items")
              : t("Lihat item", "View items")}
          </Button>
          {group.status === "active" ? (
            <Button type="button" variant="text" onClick={onLeave}>
              {t("Keluar", "Leave")}
            </Button>
          ) : null}
        </div>
      </div>
      {open ? (
        <div className="mt-4 border-t border-border pt-4">
          {items.isPending ? (
            <Skeleton className="h-16 w-full" />
          ) : items.isError ? (
            <p className="text-body text-destructive-text">
              {t("Item belum bisa dimuat.", "Items could not be loaded.")}
            </p>
          ) : items.data.length === 0 ? (
            <p className="text-body text-muted-foreground">
              {t("Belum ada item di grup ini.", "No items in this group yet.")}
            </p>
          ) : (
            <ul className="space-y-3">
              {items.data.map((item) => (
                <li
                  key={item.id}
                  className="border-b border-border pb-3 last:border-0 last:pb-0"
                >
                  <p className="text-body text-foreground">{item.title}</p>
                  <p className="text-caption text-muted-foreground">
                    {item.kind} · {item.status}
                    {item.dueAt
                      ? ` · ${new Date(item.dueAt).toLocaleString(locale)}`
                      : ""}
                    {item.creatorName ? ` · ${item.creatorName}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  )
}
