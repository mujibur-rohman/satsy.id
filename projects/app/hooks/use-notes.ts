"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { messageForUser } from "@/lib/api/error"
import { memoriesApi } from "@/lib/api/memories"
import type { MemoryNoteInput, MemoryNotesQuery } from "@/lib/api/types"
import { queryKeys } from "@/lib/query/keys"
import { memoryNotesQuery } from "@/lib/query/options"

export function useNotes(query: MemoryNotesQuery = {}) {
  return useQuery(memoryNotesQuery(query))
}

export function useCreateNote() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: memoriesApi.createNote,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.memories.all })
      toast.success("Catatan tersimpan")
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useUpdateNote() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: Partial<MemoryNoteInput> & { id: string }) =>
      memoriesApi.updateNote(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.memories.all })
      toast.success("Perubahan tersimpan")
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useDeleteNote() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: memoriesApi.removeNote,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.memories.all })
      toast.success("Catatan dihapus")
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}
