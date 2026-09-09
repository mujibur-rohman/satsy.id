import test from "node:test"
import assert from "node:assert/strict"
import type { Item, TaskBoardStatus } from "../lib/api/types"

const { moveTask, changedTaskMoves } = await import(
  new URL("../lib/task-board.ts", import.meta.url).href
)
const task = (
  id: string,
  status: TaskBoardStatus = "active",
  sortOrder = 0
): Item =>
  ({
    id,
    status,
    sortOrder,
    kind: "task",
    title: id,
    completedAt: null,
    tags: [],
  }) as unknown as Item

test("moves to an empty column without losing other cards", () => {
  const before = [task("a"), task("b", "active", 1)]
  const after: Item[] = moveTask(before, "a", "in_progress")
  assert.deepEqual(
    after.map(({ id, status }) => [id, status]),
    [
      ["b", "active"],
      ["a", "in_progress"],
    ]
  )
  assert.equal(before[0].status, "active")
})
test("reorders both upwards and downwards", () => {
  const cards = [task("a"), task("b", "active", 1), task("c", "active", 2)]
  assert.deepEqual(
    moveTask(cards, "a", "active", "c", true).map((i: Item) => i.id),
    ["b", "c", "a"]
  )
  assert.deepEqual(
    moveTask(cards, "c", "active", "a").map((i: Item) => i.id),
    ["c", "a", "b"]
  )
})
test("moving relative to a filtered card preserves hidden cards", () => {
  const cards = [
    task("hidden"),
    task("visible", "active", 1),
    task("moving", "in_progress"),
  ]
  const next: Item[] = moveTask(cards, "moving", "active", "visible")
  assert.deepEqual(
    next.map((i) => i.id),
    ["hidden", "moving", "visible"]
  )
  assert.equal(new Set(next.map((i) => i.id)).size, cards.length)
})
test("completion stamps time, reopening clears it, reordering preserves it", () => {
  const done: Item[] = moveTask([task("a")], "a", "done")
  assert.ok(done[0].completedAt)
  assert.equal(moveTask(done, "a", "done")[0].completedAt, done[0].completedAt)
  assert.equal(moveTask(done, "a", "active")[0].completedAt, null)
})
test("self and unknown drops produce no writes", () => {
  const cards = [task("a")]
  assert.deepEqual(
    changedTaskMoves(cards, moveTask(cards, "a", "active", "a")),
    []
  )
  assert.deepEqual(
    changedTaskMoves(cards, moveTask(cards, "missing", "done")),
    []
  )
})
test("payload contains only changed tasks and dense nonnegative positions", () => {
  const cards = [task("a"), task("b", "active", 1), task("done", "done")]
  const next = moveTask(cards, "b", "in_progress")
  assert.deepEqual(changedTaskMoves(cards, next), [
    { id: "b", status: "in_progress", sortOrder: 0 },
  ])
})
