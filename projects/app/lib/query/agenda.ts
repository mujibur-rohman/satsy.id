import { itemsApi } from "@/lib/api/items"
import type { Item, ItemPage } from "@/lib/api/types"

/** Collect every page so older overdue items cannot hide today's agenda. */
export async function loadAgenda(): Promise<ItemPage> {
  const items: Item[] = []
  let total = 0
  do {
    const page = await itemsApi.list({
      kind: ["reminder", "task", "event"],
      status: ["active", "snoozed"],
      limit: 200,
      offset: items.length,
    })
    total = page.total
    items.push(...page.items)
    if (!page.items.length) break
  } while (items.length < total)
  return { items, total, limit: items.length, offset: 0 }
}
