import { ApiError, type ErrorEnvelope } from "./error"

/**
 * Satu-satunya jalan keluar ke REST API. Tidak ada koneksi database dari sisi
 * web (02 §3.6) — semua data lewat sini.
 *
 * Sesi dibawa oleh cookie httpOnly milik API. Di browser cookie ikut karena
 * `credentials: "include"`; di server cookie harus diteruskan sendiri, jadi
 * `next/headers` dibaca secara dinamis supaya tidak ikut ke bundle klien.
 */

const BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3100/api/v1"
).replace(/\/$/, "")

type QueryValue = string | number | boolean | null | undefined | string[]

export interface RequestOptions extends Omit<RequestInit, "body"> {
  /** Diserialisasi jadi query string; nilai kosong dibuang, array jadi CSV. */
  params?: Record<string, QueryValue>
  /** Objek apa pun akan di-JSON-kan beserta header Content-Type-nya. */
  body?: unknown
}

export async function apiFetch<T>(
  path: string,
  { params, body, headers, ...init }: RequestOptions = {}
): Promise<T> {
  const url = BASE_URL + path + toQueryString(params)

  const response = await fetch(url, {
    ...init,
    credentials: "include",
    headers: {
      accept: "application/json",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(await forwardedCookieHeader()),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  if (!response.ok) {
    throw new ApiError(response.status, await readEnvelope(response))
  }

  // 204 No Content — dipakai oleh DELETE dan logout.
  if (
    response.status === 204 ||
    response.headers.get("content-length") === "0"
  ) {
    return undefined as T
  }

  return (await response.json()) as T
}

export const api = {
  get: <T>(path: string, options?: RequestOptions) =>
    apiFetch<T>(path, { ...options, method: "GET" }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiFetch<T>(path, { ...options, method: "POST", body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiFetch<T>(path, { ...options, method: "PATCH", body }),
  delete: <T>(path: string, options?: RequestOptions) =>
    apiFetch<T>(path, { ...options, method: "DELETE" }),
}

function toQueryString(params: RequestOptions["params"]): string {
  if (!params) {
    return ""
  }

  const search = new URLSearchParams()

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") {
      continue
    }

    if (Array.isArray(value)) {
      if (value.length > 0) {
        search.set(key, value.join(","))
      }

      continue
    }

    search.set(key, String(value))
  }

  const query = search.toString()

  return query ? `?${query}` : ""
}

async function forwardedCookieHeader(): Promise<Record<string, string>> {
  if (typeof window !== "undefined") {
    return {}
  }

  const { cookies } = await import("next/headers")
  const cookie = (await cookies()).toString()

  return cookie ? { cookie } : {}
}

async function readEnvelope(
  response: Response
): Promise<Partial<ErrorEnvelope>> {
  try {
    return (await response.json()) as Partial<ErrorEnvelope>
  } catch {
    return { statusCode: response.status, error: response.statusText }
  }
}
