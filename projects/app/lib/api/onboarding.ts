import { api } from "./client"
import type {
  Channel,
  ChannelSelection,
  OnboardingState,
  SurveyInput,
} from "./types"

/**
 * Empat layar F01 §4, masing-masing satu panggilan. Menutup tab paling banyak
 * kehilangan satu jawaban, dan `nextStep` dari `state()` yang menentukan
 * pengguna melanjutkan dari mana.
 */
export const onboardingApi = {
  state: () => api.get<OnboardingState>("/onboarding"),

  /** Melewati pun tetap menulis barisnya, jadi "tidak menjawab" dan
   *  "belum ditanya" tetap dua hal yang berbeda. */
  survey: (input: SurveyInput) => api.post<void>("/onboarding/survey", input),

  plan: (plan: "free" | "trial") =>
    api.post<void>("/onboarding/plan", { plan }),

  proactive: (enabled: boolean) =>
    api.post<void>("/onboarding/proactive", { enabled }),

  channels: (channels: Channel[]) =>
    api.post<ChannelSelection>("/onboarding/channels", { channels }),
}
