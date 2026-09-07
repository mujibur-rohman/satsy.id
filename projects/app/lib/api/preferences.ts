import { api } from "./client"
import type { UpdateUserPreferencesInput, UserPreferences } from "./types"

export const preferencesApi = {
  get: () => api.get<UserPreferences>("/users/preferences"),
  update: (input: UpdateUserPreferencesInput) =>
    api.patch<UserPreferences>("/users/preferences", input),
}
