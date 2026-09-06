import * as React from "react"

const MOBILE_BREAKPOINT = 768
const QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

/**
 * `useSyncExternalStore` dan bukan `useEffect` + `setState`: media query adalah
 * sumber di luar React, jadi dibaca langsung saat render alih-alih disalin ke
 * state lewat efek yang memicu render kedua.
 */
export function useIsMobile() {
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

function subscribe(onStoreChange: () => void) {
  const mql = window.matchMedia(QUERY)

  mql.addEventListener("change", onStoreChange)

  return () => mql.removeEventListener("change", onStoreChange)
}

function getSnapshot() {
  return window.matchMedia(QUERY).matches
}

// Di server lebar layar tidak diketahui. Tetap `false` supaya HTML hasil render
// server sama dengan render pertama di klien — nilai sebenarnya masuk tepat
// setelah hydration.
function getServerSnapshot() {
  return false
}
