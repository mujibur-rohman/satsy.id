import type { APIRequestContext } from "@playwright/test"

/** Test data made through the same API the dashboard uses. */

export interface Item {
  id: string
  kind: "reminder" | "task" | "event"
  status: string
  title: string
  body: string | null
  dueAt: string | null
  endsAt: string | null
  recurrence: string | null
  recurrenceUntil: string | null
  leadMinutes: number | null
  priority: number | null
  tags: string[]
  snoozedUntil: string | null
  sortOrder: number
}

export async function createItem(api: APIRequestContext, body: Partial<Item> & { kind: Item["kind"]; title: string }): Promise<Item> {
  const response = await api.post("items", { data: body })
  if (!response.ok()) throw new Error(`POST /items ${response.status()}: ${await response.text()}`)
  return response.json()
}

export async function getItem(api: APIRequestContext, id: string): Promise<Item | null> {
  const response = await api.get(`items/${id}`)
  return response.ok() ? response.json() : null
}

export async function listItems(api: APIRequestContext, params: Record<string, string | number> = {}): Promise<{ data: Item[]; total: number }> {
  const response = await api.get("items", { params })
  if (!response.ok()) throw new Error(`GET /items ${response.status()}: ${await response.text()}`)
  const body = await response.json()
  return { data: body.items, total: body.total }
}

/** A whole minute, `h` hours ahead (whole minutes keep schedule checks exact). */
export const hoursFromNow = (h: number) =>
  new Date(Math.ceil((Date.now() + h * 3_600_000) / 60_000) * 60_000).toISOString()
