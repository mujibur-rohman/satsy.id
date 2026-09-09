"use client"

import { useEffect, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useI18n } from "@/components/locale-provider"
import { useChannels } from "@/hooks/use-channels"
import { channelsApi } from "@/lib/api/channels"
import { messageForUser } from "@/lib/api/error"
import { queryKeys } from "@/lib/query/keys"
import type { Channel } from "@/lib/api/types"

type Offer = { channel: Channel; url: string; code: string; expiresAt: string; previousLinkedAt: string | null }

export function ChannelConnections() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const [offer, setOffer] = useState<Offer | null>(null)
  const channels = useChannels({ poll: offer ? 3000 : false })
  const linked = offer && channels.data?.some(link => link.channel === offer.channel && link.linkedAt && link.linkedAt !== offer.previousLinkedAt)
  useEffect(() => {
    if (!linked) return
    void queryClient.invalidateQueries({ queryKey: queryKeys.preferences.current() })
    void queryClient.invalidateQueries({ queryKey: queryKeys.session.me() })
  }, [linked, queryClient])
  const connect = useMutation({
    mutationFn: async (channel: Channel): Promise<Offer> => {
      const previousLinkedAt = channels.data?.find(link => link.channel === channel)?.linkedAt ?? null
      if (channel === "telegram") {
        const result = await channelsApi.offerTelegram()
        return { ...result, channel, url: result.deepLink, previousLinkedAt }
      }
      const result = await channelsApi.offerWhatsApp()
      return { ...result, channel, url: `https://wa.me/${result.phoneNumber.replace(/\D/g, "")}?text=${encodeURIComponent(result.code)}`, previousLinkedAt }
    },
    onSuccess: setOffer,
    onError: error => toast.error(messageForUser(error)),
  })
  return (
    <div className="mt-5 flex flex-col gap-3">
      <p className="text-caption text-muted-foreground">
        {t("Hubungkan kanal baru untuk beralih. Kanal baru aktif setelah kode dikirim dan terverifikasi.", "Connect a channel to switch. It becomes active after you send and verify the code.")}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={connect.isPending} onClick={() => connect.mutate("telegram")}>
          {connect.isPending && connect.variables === "telegram" ? <Spinner data-icon="inline-start" /> : null}
          {t("Hubungkan Telegram", "Connect Telegram")}
        </Button>
        <Button type="button" variant="outline" disabled={connect.isPending} onClick={() => connect.mutate("whatsapp")}>
          {connect.isPending && connect.variables === "whatsapp" ? <Spinner data-icon="inline-start" /> : null}
          {t("Hubungkan WhatsApp", "Connect WhatsApp")}
        </Button>
      </div>
      {offer ? (
        <div className="flex flex-col items-start gap-2" role="status">
          {linked ? <p>{t("Kanal terhubung dan aktif.", "Channel connected and active.")}</p> : <>
            <p className="text-caption text-muted-foreground">{t("Kirim kode ini lewat chat:", "Send this code in chat:")} <strong>{offer.code}</strong></p>
            <Button variant="secondary" nativeButton={false} render={<a href={offer.url} target="_blank" rel="noreferrer" />}>
              {t("Buka chat untuk menghubungkan", "Open chat to connect")}
            </Button>
            <p className="text-caption text-muted-foreground">{t("Kode berlaku sampai", "Code expires at")} {new Date(offer.expiresAt).toLocaleTimeString()}</p>
          </>}
        </div>
      ) : null}
    </div>
  )
}
