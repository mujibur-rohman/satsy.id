"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { messageForUser } from "@/lib/api/error"
import { itemsApi } from "@/lib/api/items"
import type {
  BulkItemsInput,
  CreateItemInput,
  Item,
  ItemPage,
  ItemsQuery,
  UpdateItemInput,
} from "@/lib/api/types"
import { queryKeys } from "@/lib/query/keys"
import { itemQuery, itemsQuery } from "@/lib/query/options"

export function useItems(query: ItemsQuery = {}) {
  return useQuery(itemsQuery(query))
}

export function useItem(id: string) {
  return useQuery(itemQuery(id))
}

export function useCreateItem() {
  const invalidateLists = useInvalidateLists()

  return useMutation({
    mutationFn: (input: CreateItemInput) => itemsApi.create(input),
    onSuccess: (item) => {
      invalidateLists()
      toast.success(`${labelFor(item.kind)} tersimpan`)
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useUpdateItem() {
  const queryClient = useQueryClient()
  const invalidateLists = useInvalidateLists()

  return useMutation({
    mutationFn: ({ id, ...input }: UpdateItemInput & { id: string }) =>
      itemsApi.update(id, input),
    onSuccess: (item) => {
      queryClient.setQueryData(queryKeys.items.detail(item.id), item)
      invalidateLists()
      toast.success("Perubahan tersimpan")
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

/**
 * Menandai selesai harus terasa langsung — daftarnya diperbarui lebih dulu,
 * lalu dikembalikan kalau server menolak.
 */
export function useCompleteItem() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => itemsApi.complete(id),

    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.items.lists() })

      const snapshot = queryClient.getQueriesData<ItemPage>({
        queryKey: queryKeys.items.lists(),
      })

      queryClient.setQueriesData<ItemPage>(
        { queryKey: queryKeys.items.lists() },
        (page) =>
          page && {
            ...page,
            items: page.items.map((item) =>
              item.id === id
                ? {
                    ...item,
                    status: "done" as const,
                    completedAt: new Date().toISOString(),
                  }
                : item
            ),
          }
      )

      return { snapshot }
    },

    onError: (error, _id, context) => {
      for (const [key, page] of context?.snapshot ?? []) {
        queryClient.setQueryData(key, page)
      }

      toast.error(messageForUser(error))
    },

    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.items.all }),
  })
}

export function useSnoozeItem() {
  const invalidateLists = useInvalidateLists()

  return useMutation({
    mutationFn: ({ id, until }: { id: string; until: string }) =>
      itemsApi.snooze(id, until),
    onSuccess: () => {
      invalidateLists()
      toast.success("Pengingat ditunda")
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useDeleteItem() {
  const invalidateLists = useInvalidateLists()

  return useMutation({
    mutationFn: (id: string) => itemsApi.remove(id),
    onSuccess: () => {
      invalidateLists()
      toast.success("Item dihapus")
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useRestoreItem() {
  const invalidateLists = useInvalidateLists()

  return useMutation({
    mutationFn: (id: string) => itemsApi.restore(id),
    onSuccess: () => {
      invalidateLists()
      toast.success("Item dikembalikan")
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

/** Aksi massal adalah alasan utama dashboard ini ada (F10 §5). */
export function useBulkItems() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: BulkItemsInput) => itemsApi.bulk(input),
    onSuccess: ({ affected }, { action }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.items.all })
      toast.success(`${affected} item ${bulkLabel(action)}`)
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useReorderTasks() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: itemsApi.reorderTasks,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.items.all }),
    onError: (error) => toast.error(messageForUser(error)),
  })
}

function useInvalidateLists() {
  const queryClient = useQueryClient()

  return () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.items.lists() })
}

function labelFor(kind: Item["kind"]): string {
  return {
    reminder: "Pengingat",
    task: "Tugas",
    note: "Catatan",
    event: "Acara",
    contact: "Kontak",
  }[kind]
}

function bulkLabel(action: BulkItemsInput["action"]): string {
  return {
    complete: "ditandai selesai",
    delete: "dihapus",
    priority: "diubah prioritasnya",
  }[action]
}
