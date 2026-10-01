"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useEffect, useState } from "react"
import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { FieldLegend, FieldSet } from "@/components/ui/field"
import { RadioGroup } from "@/components/ui/radio"
import { Skeleton } from "@/components/ui/skeleton"
import { useChannels } from "@/hooks/use-channels"
import { useSession } from "@/hooks/use-session"
import { groupsApi, type Group, type GroupActivation } from "@/lib/api/groups"
import { ROUTES } from "@/lib/routes"

export function SettingsGroupsView() {
  const { locale, t } = useI18n()
  const { user } = useSession()
  const channels = useChannels()
  const client = useQueryClient()
  const [activation, setActivation] = useState<
    (GroupActivation & { channel: "telegram" | "whatsapp" }) | null
  >(null)
  const [channel, setChannel] = useState<"telegram" | "whatsapp">("telegram")
  const [error, setError] = useState("")
  const [leaveError, setLeaveError] = useState("")
  const [now, setNow] = useState(() => Date.now())
  const expired = Boolean(activation && Date.parse(activation.expiresAt) <= now)
  const groups = useQuery({
    queryKey: ["groups"],
    queryFn: groupsApi.list,
    refetchInterval: activation && !expired ? 5000 : false,
  })
  const connected = channels.data?.some(
    (link) => link.channel === channel && link.linkedAt
  )
  const channelName = channel === "telegram" ? "Telegram" : "WhatsApp"
  const expiresAt = activation
    ? new Intl.DateTimeFormat(locale, {
        timeZone: user?.timezone,
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(activation.expiresAt))
    : ""

  useEffect(() => {
    if (!activation) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [activation])

  const create = useMutation({
    mutationFn: (selectedChannel: "telegram" | "whatsapp") =>
      groupsApi.activation(selectedChannel),
    onSuccess: (value, selectedChannel) => {
      setActivation({ ...value, channel: selectedChannel })
      setNow(Date.now())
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
    onSuccess: () => {
      setLeaveError("")
      void client.invalidateQueries({ queryKey: ["groups"] })
    },
    onError: (reason) =>
      setLeaveError(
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
              "Aktifkan Satsy di grup yang kamu kelola. Anggota grup bisa memanggilnya, dan pemakaian mengurangi energy akunmu.",
              "Activate Satsy in a group you manage. Members can call it, and usage counts against your energy."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <FieldSet>
            <FieldLegend id="group-channel-label">
              {t("1. Pilih aplikasi grup", "1. Choose the group app")}
            </FieldLegend>
            <RadioGroup
              name="group-channel"
              aria-labelledby="group-channel-label"
              color="primary"
              value={channel}
              disabled={create.isPending}
              onChange={(value) => {
                setChannel(value as "telegram" | "whatsapp")
                setActivation(null)
                setError("")
              }}
              items={[
                {
                  value: "telegram",
                  label: "Telegram",
                  helperText: t("Untuk grup Telegram", "For Telegram groups"),
                },
                {
                  value: "whatsapp",
                  label: "WhatsApp",
                  helperText: t("Untuk grup WhatsApp", "For WhatsApp groups"),
                },
              ]}
              className="gap-4 sm:flex-row sm:gap-8"
            />
          </FieldSet>

          <div className="flex flex-col gap-2 border-t border-border pt-5">
            <h3 className="text-label font-semibold text-foreground">
              {t("2. Siapkan kode aktivasi", "2. Prepare an activation code")}
            </h3>
            {user?.plan !== "max" ? (
              <p className="text-sm text-muted-foreground">
                {t(
                  "Fitur grup tersedia di paket Max.",
                  "Groups are available on Max."
                )}{" "}
                <Link
                  href={ROUTES.subscription}
                  className="text-primary underline underline-offset-4"
                >
                  {t("Lihat paket", "View plans")}
                </Link>
              </p>
            ) : channels.isPending ? (
              <Skeleton className="h-5 w-72" />
            ) : channels.isError ? (
              <p className="text-sm text-destructive-text">
                {t(
                  "Status kanal belum bisa dimuat. Coba muat ulang halaman.",
                  "Channel status could not be loaded. Refresh the page."
                )}
              </p>
            ) : !connected ? (
              <p className="text-sm text-muted-foreground">
                {t(
                  `Hubungkan akun ${channelName} pribadimu di bagian Kanal chat di atas sebelum mengaktifkan grup.`,
                  `Connect your personal ${channelName} account in Chat channels above before activating a group.`
                )}
              </p>
            ) : activation && !expired ? (
              <p className="text-sm text-muted-foreground">
                {t(
                  "Kode sudah siap. Lanjutkan langkah di bawah.",
                  "Your code is ready. Continue with the steps below."
                )}
              </p>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">
                  {t(
                    "Kamu harus menjadi admin grup. Kode hanya berlaku 10 menit.",
                    "You must be a group admin. The code is valid for 10 minutes."
                  )}
                </p>
                <Button
                  type="button"
                  onClick={() => create.mutate(channel)}
                  loading={create.isPending}
                  disabled={create.isPending}
                  className="self-start"
                >
                  {expired
                    ? t("Buat kode baru", "Create a new code")
                    : t("Buat kode aktivasi", "Create activation code")}
                </Button>
              </>
            )}
          </div>

          {activation && !expired && (
            <section
              aria-label={t(
                "Langkah menghubungkan grup",
                "Group connection steps"
              )}
              className="flex flex-col gap-4 border-t border-border pt-5"
            >
              <div>
                <h3 className="text-label font-semibold text-foreground">
                  {t("3. Selesaikan di grup", "3. Finish in the group")}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t(
                    "Grup akan muncul otomatis di daftar bawah setelah berhasil.",
                    "The group will appear in the list below automatically when connected."
                  )}
                </p>
              </div>
              <ol className="flex flex-col gap-4">
                <li className="flex gap-3">
                  <span
                    aria-hidden="true"
                    className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium"
                  >
                    1
                  </span>
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="font-medium text-foreground">
                      {t("Tambahkan Satsy ke grup", "Add Satsy to the group")}
                    </p>
                    {activation.channel === "telegram" ? (
                      <p className="text-sm text-muted-foreground">
                        {t(
                          "Buka tautan ini lalu pilih grup yang kamu kelola:",
                          "Open this link and choose a group you manage:"
                        )}{" "}
                        <a
                          href={activation.botUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary underline underline-offset-4"
                        >
                          {t("Buka Telegram", "Open Telegram")}
                        </a>
                      </p>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        {t(
                          `Tambahkan nomor ${activation.botContact ?? "Satsy"} sebagai anggota grup WhatsApp.`,
                          `Add ${activation.botContact ?? "Satsy"} as a member of the WhatsApp group.`
                        )}
                      </p>
                    )}
                  </div>
                </li>
                <li className="flex gap-3">
                  <span
                    aria-hidden="true"
                    className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium"
                  >
                    2
                  </span>
                  <div className="flex min-w-0 flex-col gap-2">
                    <p className="font-medium text-foreground">
                      {t(
                        "Kirim perintah sebagai admin",
                        "Send the command as an admin"
                      )}
                    </p>
                    <code className="block w-fit max-w-full rounded-lg bg-muted px-3 py-2 font-mono text-sm break-all text-foreground">
                      /sambunggrup {activation.code}
                    </code>
                    <p className="text-xs text-muted-foreground">
                      {t(
                        `Kode berlaku sampai ${expiresAt}. Gunakan perintah di atas, bukan kode penautan akun pribadi.`,
                        `Code valid until ${expiresAt}. Use the command above, not a personal account linking code.`
                      )}
                    </p>
                  </div>
                </li>
              </ol>
            </section>
          )}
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
            {activation && !expired ? (
              <span className="text-caption text-muted-foreground">
                {t("Menunggu grup terhubung…", "Waiting for the group…")}
              </span>
            ) : (
              <Button
                type="button"
                variant="text"
                onClick={() => void groups.refetch()}
              >
                {t("Perbarui", "Refresh")}
              </Button>
            )}
          </div>
          <CardDescription>
            {t(
              "Item grup terpisah dari pengingat dan tugas pribadi.",
              "Group items stay separate from personal reminders and tasks."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {leaveError ? (
            <p role="alert" className="text-body text-destructive-text">
              {leaveError}
            </p>
          ) : null}
          {groups.data.length === 0 ? (
            <p className="text-body text-muted-foreground">
              {t(
                "Belum ada grup yang terhubung. Ikuti langkah di atas untuk menambahkan yang pertama.",
                "No groups connected yet. Follow the steps above to add your first one."
              )}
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
