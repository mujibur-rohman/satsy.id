import { sql } from "./db.ts"
import { URLS } from "./env.ts"

export type TripayStatus = "PAID" | "EXPIRED" | "FAILED" | "REFUND"

/**
 * Tells the Tripay fake that the user's newest payment changed status, and
 * fires the signed callback at the API — what Tripay does when someone pays.
 */
export async function settleLatestPayment(userId: string, status: TripayStatus = "PAID") {
  const [payment] = await sql<{ id: string; gateway_order_id: string }>(
    "select id, gateway_order_id from payments where user_id = $1 order by created_at desc limit 1",
    [userId]
  )
  if (!payment) throw new Error(`user ${userId} has no payment to settle`)
  const response = await fetch(`${URLS.mail}/tripay/_e2e/settle`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ merchantRef: payment.gateway_order_id, status }),
  })
  const body = (await response.json()) as { callbackStatus?: number; callback?: string }
  if (body.callbackStatus !== 200) {
    throw new Error(`Tripay callback answered ${body.callbackStatus}: ${body.callback}`)
  }
  return payment.id
}
