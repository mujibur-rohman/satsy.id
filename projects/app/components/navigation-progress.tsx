"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useState,
  type ReactNode,
} from "react"
import { useI18n } from "@/components/locale-provider"

const NavigationActivity = createContext<
  (id: string, pending: boolean) => void
>(() => {})

export function NavigationProgressProvider({
  children,
}: {
  children: ReactNode
}) {
  const { t } = useI18n()
  const [active, setActive] = useState<Set<string>>(() => new Set())
  const report = useCallback((id: string, pending: boolean) => {
    setActive((current) => {
      if (current.has(id) === pending) return current
      const next = new Set(current)
      if (pending) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])
  return (
    <NavigationActivity.Provider value={report}>
      {children}
      {active.size > 0 && (
        <div
          className="navigation-progress"
          role="progressbar"
          aria-label={t("Memuat halaman", "Loading page")}
        >
          <span />
        </div>
      )}
    </NavigationActivity.Provider>
  )
}

export function useNavigationPending(pending: boolean) {
  const id = useId()
  const report = useContext(NavigationActivity)
  useEffect(() => {
    report(id, pending)
    return () => report(id, false)
  }, [id, pending, report])
}
