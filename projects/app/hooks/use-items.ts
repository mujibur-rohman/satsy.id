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
  ItemTagsQuery,
  UpdateItemInput,
} from "@/lib/api/types"
import { queryKeys } from "@/lib/query/keys"
import {
  itemNavigationCountsQuery,
  itemQuery,
  itemsQuery,
  itemTagsQuery,
} from "@/lib/query/options"
import { useI18n } from "@/components/locale-provider"

export function useItems(query: ItemsQuery = {}) {
  return useQuery(itemsQuery(query))
}

export function useItemNavigationCounts() {
  return useQuery(itemNavigationCountsQuery())
}

/** The categories this account actually uses, for filter dropdowns. */
export function useItemTags(query: ItemTagsQuery = {}) {
  return useQuery(itemTagsQuery(query))
}

export function useItem(id: string) {
  return useQuery(itemQuery(id))
}

export function useCreateItem() {
  const { locale, t } = useI18n()
  const invalidateLists = useInvalidateLists()

  return useMutation({
    mutationFn: (input: CreateItemInput) => itemsApi.create(input),
    onSuccess: (item) => {
      invalidateLists()
      if (item.conflicts.length > 0) {
        toast.warning(
          t(
            labelFor(item.kind) + " tersimpan, tetapi waktunya bentrok.",
            labelFor(item.kind, locale) + " saved, but its time overlaps."
          ),
          { description: conflictDescription(item.conflicts, locale) }
        )
        return
      }
      toast.success(
        t(
          `${labelFor(item.kind)} tersimpan`,
          `${labelFor(item.kind, locale)} saved`
        )
      )
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useUpdateItem() {
  const { locale, t } = useI18n()
  const queryClient = useQueryClient()
  const invalidateLists = useInvalidateLists()

  return useMutation({
    mutationFn: ({ id, ...input }: UpdateItemInput & { id: string }) =>
      itemsApi.update(id, input),
    onSuccess: (item) => {
      queryClient.setQueryData(queryKeys.items.detail(item.id), item)
      invalidateLists()
      if (item.conflicts.length > 0) {
        toast.warning(
          t(
            "Perubahan tersimpan, tetapi waktunya bentrok.",
            "Changes saved, but the time overlaps."
          ),
          { description: conflictDescription(item.conflicts, locale) }
        )
        return
      }
      toast.success(t("Perubahan tersimpan", "Changes saved"))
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
  const { t } = useI18n()
  const invalidateLists = useInvalidateLists()

  return useMutation({
    mutationFn: ({ id, until }: { id: string; until: string }) =>
      itemsApi.snooze(id, until),
    onSuccess: () => {
      invalidateLists()
      toast.success(t("Pengingat ditunda", "Reminder snoozed"))
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useDeleteItem() {
  const { t } = useI18n()
  const invalidateLists = useInvalidateLists()

  return useMutation({
    mutationFn: (id: string) => itemsApi.remove(id),
    onSuccess: () => {
      invalidateLists()
      toast.success(t("Item dihapus", "Item deleted"))
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useRestoreItem() {
  const { t } = useI18n()
  const invalidateLists = useInvalidateLists()

  return useMutation({
    mutationFn: (id: string) => itemsApi.restore(id),
    onSuccess: () => {
      invalidateLists()
      toast.success(t("Item dikembalikan", "Item restored"))
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

/** Aksi massal adalah alasan utama dashboard ini ada (F10 §5). */
export function useBulkItems() {
  const { locale, t } = useI18n()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: BulkItemsInput) => itemsApi.bulk(input),
    onSuccess: ({ affected }, { action }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.items.all })
      toast.success(
        t(
          `${affected} item ${bulkLabel(action)}`,
          `${affected} items ${bulkLabel(action, locale)}`
        )
      )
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
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.items.lists() }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.items.navigationCounts(),
      }),
    ])
}

function labelFor(kind: Item["kind"], locale = "id-ID"): string {
  if (locale === "en-US")
    return {
      reminder: "Reminder",
      task: "Task",
      event: "Event",
      contact: "Contact",
    }[kind]
  return {
    reminder: "Pengingat",
    task: "Tugas",
    event: "Acara",
    contact: "Kontak",
  }[kind]
}

function conflictDescription(
  conflicts: Array<{ title: string }>,
  locale: string
): string {
  const shown = conflicts.slice(0, 2).map(({ title }) => title)
  const remaining = conflicts.length - shown.length
  if (remaining === 0) return shown.join(", ")
  return locale === "en-US"
    ? shown.join(", ") + " and " + remaining + " more"
    : shown.join(", ") + " dan " + remaining + " lainnya"
}

function bulkLabel(action: BulkItemsInput["action"], locale = "id-ID"): string {
  if (locale === "en-US")
    return {
      complete: "marked done",
      delete: "deleted",
      priority: "reprioritized",
    }[action]
  return {
    complete: "ditandai selesai",
    delete: "dihapus",
    priority: "diubah prioritasnya",
  }[action]
}
