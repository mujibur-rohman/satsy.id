"use client"

import { UnstyledButton } from "@mantine/core"
import { useState, type ReactNode } from "react"
import { ChevronDownIcon } from "lucide-react"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/mantine/overlays"
import { useIsMobile } from "@/hooks/use-mobile"

/** Secondary detail is one tap away on phones and stays open on desktop. */
export function WorkspaceDisclosure({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const mobile = useIsMobile()
  const [open, setOpen] = useState(false)
  return (
    <Collapsible
      open={!mobile || open}
      onOpenChange={setOpen}
      className="workspace-disclosure"
    >
      <CollapsibleTrigger
        render={<UnstyledButton />}
        className="workspace-disclosure-trigger"
      >
        {title}
        <ChevronDownIcon size={18} aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent className="workspace-disclosure-content">
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}
