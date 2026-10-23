import { test as base, expect, type Page, type APIRequestContext } from "@playwright/test"
import { createUser, deleteUser, type TestUser, type TestUserOptions } from "./db.ts"
import { URLS } from "./env.ts"
import { SESSION_COOKIE, mintSessionToken } from "./session.ts"

export interface CaughtEmail {
  id: string
  to: string[]
  kind: string | null
  subject: string
  html: string
  text?: string
  receivedAt: string
}

export interface Inbox {
  /** Waits until an email of this kind reaches the address, and returns it. */
  waitFor(to: string, kind: string, timeoutMs?: number): Promise<CaughtEmail>
  /** Everything an address has received so far. */
  all(to: string): Promise<CaughtEmail[]>
  /** Asserts nothing of this kind arrives within the window. */
  expectNone(to: string, kind: string, windowMs?: number): Promise<void>
}

interface Fixtures {
  /** Makes a user in the database. Cleaned up after the test. */
  makeUser: (options?: TestUserOptions) => Promise<TestUser>
  /** Signs the page in as this user, without Google. */
  signIn: (user: TestUser, page?: Page) => Promise<void>
  /** An onboarded free user, already signed in on `page`. */
  user: TestUser
  inbox: Inbox
  /** Requests to the API carrying the session of the last signed-in user. */
  apiAs: (user: TestUser) => Promise<APIRequestContext>
}

async function addSessionCookie(page: Page, user: TestUser) {
  await page.context().addCookies([
    {
      name: SESSION_COOKIE,
      value: mintSessionToken(user.id),
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ])
}

export const test = base.extend<Fixtures>({
  makeUser: async ({}, use) => {
    const made: TestUser[] = []
    await use(async (options) => {
      const user = await createUser(options)
      made.push(user)
      return user
    })
    if (!process.env.E2E_KEEP_DATA) {
      for (const user of made) await deleteUser(user.id).catch(() => {})
    }
  },

  signIn: async ({ page }, use) => {
    await use(async (user, target = page) => addSessionCookie(target, user))
  },

  user: async ({ makeUser, signIn }, use) => {
    const user = await makeUser()
    await signIn(user)
    await use(user)
  },

  apiAs: async ({ playwright }, use) => {
    const contexts: APIRequestContext[] = []
    await use(async (user) => {
      const context = await playwright.request.newContext({
        baseURL: `${URLS.api}/`,
        extraHTTPHeaders: { cookie: `${SESSION_COOKIE}=${mintSessionToken(user.id)}` },
      })
      contexts.push(context)
      return context
    })
    for (const context of contexts) await context.dispose()
  },

  inbox: async ({ request }, use) => {
    const all = async (to: string): Promise<CaughtEmail[]> => {
      const response = await request.get(`${URLS.mail}/emails`, { params: { to } })
      return (await response.json()) as CaughtEmail[]
    }
    await use({
      all,
      async waitFor(to, kind, timeoutMs = 30_000) {
        let found: CaughtEmail | undefined
        await expect
          .poll(
            async () => {
              found = (await all(to)).find((m) => m.kind === kind)
              return Boolean(found)
            },
            { timeout: timeoutMs, message: `email "${kind}" to ${to}` }
          )
          .toBe(true)
        return found!
      },
      async expectNone(to, kind, windowMs = 5_000) {
        await new Promise((r) => setTimeout(r, windowMs))
        const matches = (await all(to)).filter((m) => m.kind === kind)
        expect(matches, `no "${kind}" email to ${to}`).toHaveLength(0)
      },
    })
  },
})

export { expect }

/** Links in an email body, for following one in the browser. */
export function linksIn(email: CaughtEmail): string[] {
  return [...email.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&"))
}

/**
 * A catalogue case that a person has to check by hand (a real Google
 * account, a phone, a screen reader). It still shows up in the report as
 * skipped-with-reason, so nothing in the catalogue silently goes untested.
 */
export function manual(id: string, title: string, reason: string) {
  test(`${id} ${title}`, { tag: "@manual", annotation: { type: "manual", description: reason } }, () => {
    test.skip(true, `manual: ${reason}`)
  })
}

/**
 * A catalogue case the product no longer has (the feature was removed or
 * redesigned). Shown in the report so the catalogue can be updated.
 */
export function obsolete(id: string, title: string, reason: string) {
  test(`${id} ${title}`, { tag: "@obsolete", annotation: { type: "obsolete", description: reason } }, () => {
    test.skip(true, `katalog usang: ${reason}`)
  })
}
