"use client"

import { useEffect, useRef } from "react"

/** A page view is recorded only after the landing page actually opens in a browser. */
export function VisitTracker() {
  const sent = useRef(false)

  useEffect(() => {
    if (sent.current) return
    sent.current = true
    void fetch("/api/visits", {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
    }).catch(() => undefined)
  }, [])

  return null
}
