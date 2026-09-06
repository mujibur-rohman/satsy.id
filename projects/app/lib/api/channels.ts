import { api } from "./client"
import type { ChannelLink, TelegramLinkOffer, WhatsAppLinkOffer } from "./types"

export const channelsApi = {
  list: () => api.get<ChannelLink[]>("/channels"),

  offerTelegram: () =>
    api.post<TelegramLinkOffer>("/channels/telegram/link-code"),

  offerWhatsApp: () =>
    api.post<WhatsAppLinkOffer>("/channels/whatsapp/link-code"),

  unlink: (id: string) => api.delete<void>(`/channels/${id}`),
}
