import { URLS } from "./env.ts"
import { createUser, deleteUser } from "./db.ts"
import { SESSION_COOKIE, mintSessionToken } from "./session.ts"

/**
 * Under `next dev` each page compiles on its first visit, and a heavy one can
 * take longer than a test is willing to wait. Opening every route once here
 * moves that cost out of the tests.
 */
export const ROUTES = [
  "/", "/tentang-kami", "/kebijakan-privasi", "/syarat-ketentuan", "/onboarding",
  "/dashboard", "/pengingat", "/tugas", "/catatan", "/acara", "/keuangan", "/file",
  "/file/sampah", "/pdf-tools", "/pencarian", "/pengaturan/akun", "/pengaturan/preferensi",
  "/pengaturan/koneksi", "/pengaturan/energy", "/pengaturan/grup", "/data-privasi",
  "/langganan", "/riwayat", "/checkout?plan=pro&period=monthly",
]

export default async function globalSetup() {
  if (process.env.E2E_SKIP_WARMUP) return
  const user = await createUser()
  const cookie = `${SESSION_COOKIE}=${mintSessionToken(user.id)}`
  const started = Date.now()
  try {
    // Two at a time: more makes `next dev` slower, not faster.
    const queue = [...ROUTES]
    await Promise.all(
      [0, 1].map(async () => {
        for (let path = queue.shift(); path; path = queue.shift()) {
          await fetch(URLS.web + path, { headers: { cookie }, signal: AbortSignal.timeout(180_000) }).catch(() => {})
        }
      })
    )
  } finally {
    await deleteUser(user.id)
  }
  console.log(`[e2e] warmed ${ROUTES.length} routes in ${Math.round((Date.now() - started) / 1000)}s`)
}
