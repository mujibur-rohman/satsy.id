import type { Item, TaskBoardMove, TaskBoardStatus } from "./api/types"

export const taskStatuses: TaskBoardStatus[] = ["active", "in_progress", "done"]

/** Move relative to a visible card without dropping hidden/filtered tasks. */
export function moveTask(
  cards: Item[],
  id: string,
  status: TaskBoardStatus,
  targetId?: string,
  after = false
): Item[] {
  const card = cards.find((item) => item.id === id)
  if (!card || targetId === id) return cards
  const remaining = cards.filter((item) => item.id !== id)
  const target = remaining.findIndex(
    (item) => item.id === targetId && item.status === status
  )
  const insert = target < 0 ? remaining.length : target + Number(after)
  const moved = {
    ...card,
    status,
    completedAt:
      status === "done" ? (card.completedAt ?? new Date().toISOString()) : null,
  }
  remaining.splice(insert, 0, moved)
  return taskStatuses.flatMap((column) =>
    remaining
      .filter((item) => item.status === column)
      .map((item, sortOrder) => ({ ...item, sortOrder }))
  )
}

export function changedTaskMoves(
  before: Item[],
  after: Item[]
): TaskBoardMove[] {
  const originals = new Map(before.map((item) => [item.id, item]))
  return after
    .filter((item) => {
      const old = originals.get(item.id)
      return (
        old && (old.status !== item.status || old.sortOrder !== item.sortOrder)
      )
    })
    .map(({ id, status, sortOrder }) => ({
      id,
      status: status as TaskBoardStatus,
      sortOrder,
    }))
}
