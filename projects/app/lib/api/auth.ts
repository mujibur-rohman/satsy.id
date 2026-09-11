import { api } from "./client"
import { ApiError } from "./error"
import type { CurrentUser, UpdateUserAccountInput, UserAccount } from "./types"
import type { SupportedLocale } from "@/lib/i18n"

export const authApi = {
  /** Null kalau tidak ada sesi — bukan lemparan error, karena "belum masuk"
   *  adalah keadaan normal di halaman publik. */
  me: async (): Promise<CurrentUser | null> => {
    try {
      return await api.get<CurrentUser>("/auth/me")
    } catch (error) {
      if (error instanceof ApiError && error.isUnauthorized) {
        return null
      }

      throw error
    }
  },

  logout: () => api.post<void>("/auth/logout"),

  updateAccount: (input: UpdateUserAccountInput) =>
    api.patch<UserAccount>("/users/account", input),
}

/** Google OAuth, satu-satunya jalan masuk (F10 §4). Tidak ada kata sandi. */
export function googleSignInUrl(
  timezone?: string,
  locale?: SupportedLocale
): string {
  const base = (
    process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3100/api/v1"
  ).replace(/\/$/, "")

  const zone =
    timezone ??
    (typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : undefined)

  const params = new URLSearchParams()
  if (zone) params.set("timezone", zone)
  if (locale) params.set("locale", locale)

  const query = params.toString()
  return `${base}/auth/google${query ? `?${query}` : ""}`
}
