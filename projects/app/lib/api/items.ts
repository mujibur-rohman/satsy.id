import { api } from "./client"
import type {
  BulkItemsInput,
  CreateItemInput,
  Item,
  ItemPage,
  ItemsQuery,
  TaskBoardMove,
  UpdateItemInput,
} from "./types"

export const itemsApi = {
  list: (query: ItemsQuery = {}) =>
    api.get<ItemPage>("/items", { params: { ...query } }),

  findOne: (id: string) => api.get<Item>(`/items/${id}`),

  create: (input: CreateItemInput) => api.post<Item>("/items", input),

  update: (id: string, input: UpdateItemInput) =>
    api.patch<Item>(`/items/${id}`, input),

  complete: (id: string) => api.post<Item>(`/items/${id}/complete`),

  snooze: (id: string, until: string) =>
    api.post<Item>(`/items/${id}/snooze`, { until }),

  remove: (id: string) => api.delete<void>(`/items/${id}`),

  restore: (id: string) => api.post<Item>(`/items/${id}/restore`),

  bulk: (input: BulkItemsInput) =>
    api.post<{ affected: number }>("/items/bulk", input),

  reorderTasks: (tasks: TaskBoardMove[]) =>
    api.patch<{ affected: number }>("/items/tasks/board", { tasks }),
}
