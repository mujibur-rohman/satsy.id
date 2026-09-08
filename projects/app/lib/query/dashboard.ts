import { itemsApi } from "@/lib/api/items"
import type { Item, ItemsQuery } from "@/lib/api/types"

async function allItems(query: ItemsQuery): Promise<Item[]> {
  const items: Item[] = []
  while (true) {
    const page = await itemsApi.list({
      ...query,
      limit: 200,
      offset: items.length,
    })
    items.push(...page.items)
    if (!page.items.length || items.length >= page.total) return items
  }
}

/** Matches ItemPage so the existing optimistic completion hook also updates this view. */
export async function loadDashboard(completedAfter: string) {
  const [open, done] = await Promise.all([
    allItems({
      kind: ["reminder", "task", "event"],
      status: ["active", "in_progress", "snoozed"],
    }),
    allItems({
      kind: ["reminder", "task", "event"],
      status: ["done"],
      completedAfter,
    }),
  ])
  const items = [
    ...new Map([...open, ...done].map((item) => [item.id, item])).values(),
  ]
  return { items, total: items.length, limit: items.length, offset: 0 }
}
