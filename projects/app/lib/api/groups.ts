import { api } from "./client"

export type Group = {
  id: string
  channel: "telegram" | "whatsapp"
  channelGroupId: string
  title: string | null
  status: "pending" | "active" | "left" | "suspended"
  activatedAt: string | null
  leftAt: string | null
}

export type GroupItem = {
  id: string
  kind: "reminder" | "task" | "event"
  title: string
  body: string | null
  dueAt: string | null
  status: "active" | "done" | "cancelled"
  creatorName: string | null
  createdAt: string
}

export type GroupActivation = {
  code: string
  expiresAt: string
  botUrl: string
  botContact?: string
}

export const groupsApi = {
  list: () => api.get<Group[]>("/groups"),
  items: (groupId: string) => api.get<GroupItem[]>(`/groups/${groupId}/items`),
  activation: (channel: "telegram" | "whatsapp") =>
    api.post<GroupActivation>("/groups/activation", { channel }),
  leave: (groupId: string) =>
    api.delete<{ status: "left" | "suspended" }>(`/groups/${groupId}`),
}
