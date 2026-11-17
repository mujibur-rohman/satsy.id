"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "@/components/mantine/notifications"

import { messageForUser } from "@/lib/api/error"
import { onboardingApi } from "@/lib/api/onboarding"
import type { Channel, ChannelSelection, SurveyInput } from "@/lib/api/types"
import { queryKeys } from "@/lib/query/keys"
import { onboardingQuery } from "@/lib/query/options"

export function useOnboardingState() {
  return useQuery(onboardingQuery())
}

/**
 * Setiap langkah memajukan `nextStep` di server, jadi state-nya selalu diambil
 * ulang setelah mutasi berhasil — bukan ditebak di klien. Itu yang membuat tab
 * yang ditutup di tengah jalan bisa melanjutkan dari tempat yang benar.
 */
function useStepMutation<TInput, TResult>(
  mutationFn: (input: TInput) => Promise<TResult>,
  onDone?: (result: TResult) => void
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.onboarding.all,
      })
      onDone?.(result)
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useSaveSurvey() {
  const queryClient = useQueryClient()
  return useStepMutation(
    (input: SurveyInput) => onboardingApi.survey(input),
    () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.session.all })
    }
  )
}

export function useChoosePlan() {
  return useStepMutation((plan: "free") => onboardingApi.plan(plan))
}

/**
 * Layar terakhir. Selesai di sini berarti "onboarded"; penautannya sendiri
 * terjadi setelah ini, di Telegram dan di WhatsApp.
 */
export function useChooseChannels(
  onDone: (selection: ChannelSelection) => void
) {
  const queryClient = useQueryClient()

  return useStepMutation(
    (channels: Channel[]) => onboardingApi.channels(channels),
    (selection) => {
      // Baru setelah server menerima: `onboardedAt` dan daftar kanal ikut
      // berubah, jadi sesi dan daftar kanal tidak boleh dipakai dari cache lama.
      queryClient.invalidateQueries({ queryKey: queryKeys.session.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.channels.all })
      onDone(selection)
    }
  )
}
