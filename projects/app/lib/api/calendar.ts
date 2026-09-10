import { api } from "./client"
import type { CalendarConnection } from "./types"

const BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3100/api/v1"
).replace(/\/$/, "")

export const calendarApi = {
  connection: () => api.get<CalendarConnection>("/calendar/connection"),
  sync: () =>
    api.post<{ created: number; updated: number; removed: number }>(
      "/calendar/sync"
    ),
  disconnect: () => api.delete<void>("/calendar/connection"),
}

export function googleCalendarConnectUrl(
  access: "read" | "write" = "read"
): string {
  const query = access === "write" ? "?access=write" : ""
  return `${BASE_URL}/calendar/google/connect${query}`
}
