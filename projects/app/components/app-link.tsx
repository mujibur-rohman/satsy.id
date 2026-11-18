"use client"

import NextLink, { useLinkStatus } from "next/link"
import { forwardRef, type ComponentPropsWithoutRef } from "react"
import { useNavigationPending } from "@/components/navigation-progress"

function LinkPendingReporter() {
  const { pending } = useLinkStatus()
  useNavigationPending(pending)
  return null
}

const AppLink = forwardRef<
  HTMLAnchorElement,
  ComponentPropsWithoutRef<typeof NextLink>
>(function AppLink({ children, ...props }, ref) {
  return (
    <NextLink {...props} ref={ref}>
      {children}
      <LinkPendingReporter />
    </NextLink>
  )
})
export default AppLink
