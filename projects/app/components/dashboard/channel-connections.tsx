"use client"

import { useEffect, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useI18n } from "@/components/locale-provider"
import { useChannels } from "@/hooks/use-channels"
import { channelsApi } from "@/lib/api/channels"
import { messageForUser } from "@/lib/api/error"
import type { Channel, ChannelLink } from "@/lib/api/types"
import { queryKeys } from "@/lib/query/keys"

type Offer = {
  channel: Channel
  url: string
  code: string
  expiresAt: string
  previousLinkedAt: string | null
}

const CHANNELS: Channel[] = ["telegram", "whatsapp"]

const CHANNEL_LABELS: Record<Channel, string> = {
  telegram: "Telegram",
  whatsapp: "WhatsApp",
}

export function ChannelConnections({
  primaryChannel,
}: {
  primaryChannel: Channel
}) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const [offer, setOffer] = useState<Offer | null>(null)
  const [confirmUnlink, setConfirmUnlink] = useState<ChannelLink | null>(null)
  const channels = useChannels({ poll: offer ? 3000 : false })
  const linkedOffer =
    offer &&
    channels.data?.some(
      (link) =>
        link.channel === offer.channel &&
        link.linkedAt &&
        link.linkedAt !== offer.previousLinkedAt
    )

  useEffect(() => {
    if (!linkedOffer) return

    const timeout = window.setTimeout(() => {
      setOffer(null)
      void queryClient.invalidateQueries({ queryKey: queryKeys.channels.all })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.preferences.current(),
      })
      void queryClient.invalidateQueries({ queryKey: queryKeys.session.me() })
      toast.success(t("Kanal berhasil terhubung.", "Channel connected."))
    }, 0)

    return () => window.clearTimeout(timeout)
  }, [linkedOffer, queryClient, t])

  const connect = useMutation({
    mutationFn: async (channel: Channel): Promise<Offer> => {
      const previousLinkedAt =
        channels.data?.find((link) => link.channel === channel)?.linkedAt ??
        null

      if (channel === "telegram") {
        const result = await channelsApi.offerTelegram()
        return {
          ...result,
          channel,
          url: result.deepLink,
          previousLinkedAt,
        }
      }

      const result = await channelsApi.offerWhatsApp()
      return {
        ...result,
        channel,
        url: `https://wa.me/${result.phoneNumber.replace(/\D/g, "")}?text=${encodeURIComponent(result.code)}`,
        previousLinkedAt,
      }
    },
    onSuccess: setOffer,
    onError: (error) => toast.error(messageForUser(error)),
  })

  const unlink = useMutation({
    mutationFn: (link: ChannelLink) => channelsApi.unlink(link.id),
    onSuccess: async (_, link) => {
      setConfirmUnlink(null)
      setOffer((current) =>
        current?.channel === link.channel ? null : current
      )
      await queryClient.invalidateQueries({ queryKey: queryKeys.channels.all })
      toast.success(
        t(
          `${CHANNEL_LABELS[link.channel]} sudah diputuskan.`,
          `${CHANNEL_LABELS[link.channel]} disconnected.`
        )
      )
    },
    onError: (error) => toast.error(messageForUser(error)),
  })

  const busy = connect.isPending || unlink.isPending

  return (
    <div className="mt-5 flex flex-col gap-3">
      <p className="text-caption text-muted-foreground">
        {t(
          "Satu akun dapat terhubung untuk setiap jenis kanal. Menautkan akun baru akan menggantikan akun lama pada kanal tersebut.",
          "One account can be connected for each channel type. Linking a new account replaces the previous account on that channel."
        )}
      </p>

      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
        {CHANNELS.map((channel) => {
          const link = channels.data?.find((item) => item.channel === channel)
          const label = CHANNEL_LABELS[channel]
          const isPrimary = link && channel === primaryChannel

          return (
            <li
              key={channel}
              className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-label text-foreground">{label}</span>
                  {link ? (
                    <Badge variant={isPrimary ? "secondary" : "outline"}>
                      {isPrimary
                        ? t("Aktif", "Active")
                        : t("Terhubung", "Connected")}
                    </Badge>
                  ) : (
                    <Badge variant="outline">
                      {t("Belum terhubung", "Not connected")}
                    </Badge>
                  )}
                </div>
                {link ? (
                  <p className="mt-1 text-caption text-muted-foreground">
                    {link.displayIdentity ??
                      (channel === "telegram"
                        ? t(
                            "Username Telegram belum tersedia",
                            "Telegram username is not available yet"
                          )
                        : t(
                            "Nomor WhatsApp belum tersedia",
                            "WhatsApp number is not available yet"
                          ))}
                  </p>
                ) : null}
              </div>

              <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setOffer(null)
                    connect.mutate(channel)
                  }}
                >
                  {connect.isPending && connect.variables === channel ? (
                    <Spinner data-icon="inline-start" />
                  ) : null}
                  {link
                    ? t("Ganti akun", "Change account")
                    : t(`Hubungkan ${label}`, `Connect ${label}`)}
                </Button>
                {link ? (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => setConfirmUnlink(link)}
                  >
                    {t("Putuskan", "Disconnect")}
                  </Button>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>

      {offer ? (
        <div
          className="flex flex-col items-start gap-2 rounded-xl bg-muted/50 p-4"
          role="status"
        >
          <p className="text-label text-foreground">
            {t(
              `Selesaikan koneksi ${CHANNEL_LABELS[offer.channel]}`,
              `Finish connecting ${CHANNEL_LABELS[offer.channel]}`
            )}
          </p>
          <p className="text-caption text-muted-foreground">
            {t("Kirim kode ini lewat chat:", "Send this code in chat:")}{" "}
            <strong className="text-foreground">{offer.code}</strong>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              nativeButton={false}
              render={<a href={offer.url} target="_blank" rel="noreferrer" />}
            >
              {t("Buka chat", "Open chat")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOffer(null)}
            >
              {t("Batalkan", "Cancel")}
            </Button>
          </div>
          <p className="text-caption text-muted-foreground">
            {t("Kode berlaku sampai", "Code expires at")}{" "}
            {new Date(offer.expiresAt).toLocaleTimeString()}
          </p>
        </div>
      ) : null}

      <AlertDialog
        open={confirmUnlink !== null}
        onOpenChange={(open) => {
          if (!open && !unlink.isPending) setConfirmUnlink(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(
                `Putuskan ${confirmUnlink ? CHANNEL_LABELS[confirmUnlink.channel] : "kanal"}?`,
                `Disconnect ${confirmUnlink ? CHANNEL_LABELS[confirmUnlink.channel] : "channel"}?`
              )}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmUnlink?.channel === primaryChannel
                ? t(
                    "Ini kanal aktifmu. Chat dan pengingat berhenti sampai kamu memilih atau menghubungkan kanal lain.",
                    "This is your active channel. Chats and reminders stop until you select or connect another channel."
                  )
                : t(
                    "Akun ini akan dilepas dari Satsy. Kamu dapat menghubungkannya kembali nanti.",
                    "This account will be disconnected from Satsy. You can connect it again later."
                  )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={unlink.isPending}>
              {t("Batal", "Cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={!confirmUnlink || unlink.isPending}
              onClick={() => {
                if (confirmUnlink) unlink.mutate(confirmUnlink)
              }}
            >
              {unlink.isPending ? <Spinner data-icon="inline-start" /> : null}
              {t("Putuskan koneksi", "Disconnect")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
