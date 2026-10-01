import { createHmac, randomUUID, timingSafeEqual } from "node:crypto"
import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"

export const runtime = "nodejs"

const VISITOR_COOKIE = "satsy_visitor"
const VISITOR_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function signedVisitor(id: string, key: string) {
  const signature = createHmac("sha256", key).update(id).digest("base64url")
  return `${id}.${signature}`
}

function verifiedVisitor(cookie: string | undefined, key: string) {
  if (!cookie || cookie.length > 100) return null
  const [id, signature, extra] = cookie.split(".")
  if (!id || !signature || extra || !VISITOR_ID.test(id)) return null
  const expected = signedVisitor(id, key).split(".")[1]
  const actualBytes = Buffer.from(signature)
  const expectedBytes = Buffer.from(expected)
  return actualBytes.length === expectedBytes.length &&
    timingSafeEqual(actualBytes, expectedBytes)
    ? id
    : null
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin")
  const host = request.headers.get("host")
  const fetchSite = request.headers.get("sec-fetch-site")
  if (
    !origin ||
    !host ||
    !URL.canParse(origin) ||
    new URL(origin).host !== host ||
    (fetchSite && fetchSite !== "same-origin")
  ) {
    return new Response(null, { status: 403 })
  }

  const key = process.env.VISIT_INGEST_KEY
  if (!key || key.length < 32) {
    return new Response(null, { status: 503 })
  }

  const visitorId =
    verifiedVisitor(request.cookies.get(VISITOR_COOKIE)?.value, key) ??
    randomUUID()
  const apiUrl = (
    process.env.VISIT_API_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    "http://localhost:3100/api/v1"
  ).replace(/\/$/, "")

  try {
    const upstream = await fetch(`${apiUrl}/internal/visits`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Visit-Ingest-Key": key,
      },
      body: JSON.stringify({ visitorId }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    })
    if (!upstream.ok) return new Response(null, { status: 503 })
  } catch {
    return new Response(null, { status: 503 })
  }

  const response = new NextResponse(null, { status: 204 })
  response.cookies.set(VISITOR_COOKIE, signedVisitor(visitorId, key), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  })
  response.headers.set("Cache-Control", "no-store")
  return response
}
