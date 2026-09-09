import { itemsApi } from "@/lib/api/items"
import type { Item } from "@/lib/api/types"
import { taskStatuses } from "@/lib/task-board"

export async function loadTasks() {
  const items: Item[] = []
  while (true) {
    const page = await itemsApi.list({
      kind: ["task"],
      status: taskStatuses,
      limit: 200,
      offset: items.length,
    })
    items.push(...page.items)
    if (!page.items.length || items.length >= page.total) break
  }
  const unique = [...new Map(items.map((item) => [item.id, item])).values()]
  return {
    items: unique,
    total: unique.length,
    limit: unique.length,
    offset: 0,
  }
}
