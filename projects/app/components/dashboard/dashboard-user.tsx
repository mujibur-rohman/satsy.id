"use client"

import { LogOutIcon } from "lucide-react"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { SidebarFooter } from "@/components/ui/sidebar"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useLogout, useSession } from "@/hooks/use-session"
import { useI18n } from "@/components/locale-provider"

export function DashboardUser() {
  const { t } = useI18n()
  const { user } = useSession()
  const logout = useLogout()

  return (
    <SidebarFooter className="border-t border-sidebar-border p-3">
      <div className="flex items-center gap-3">
        <Avatar>
          <AvatarFallback>
            {initialsOf(user?.displayName, user?.email)}
          </AvatarFallback>
        </Avatar>

        <div className="flex min-w-0 flex-1 flex-col">
          {user ? (
            <>
              <span className="truncate text-label text-sidebar-foreground">
                {user.displayName ?? user.email}
              </span>
              <span className="truncate text-caption text-muted-foreground">
                {user.email}
              </span>
            </>
          ) : (
            <>
              <Skeleton className="h-4 w-28" />
              <Skeleton className="mt-1 h-3 w-36" />
            </>
          )}
        </div>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="min-h-11 min-w-11"
                onClick={() => logout.mutate()}
                disabled={logout.isPending}
              >
                {logout.isPending ? <Spinner /> : <LogOutIcon />}
                <span className="sr-only">{t("Keluar", "Sign out")}</span>
              </Button>
            }
          />
          <TooltipContent side="top">{t("Keluar", "Sign out")}</TooltipContent>
        </Tooltip>
      </div>
    </SidebarFooter>
  )
}

/** Inisial dari nama, jatuh ke huruf pertama email kalau namanya kosong. */
function initialsOf(
  name: string | null | undefined,
  email: string | undefined
) {
  const source = name?.trim() || email?.trim()

  if (!source) {
    return "?"
  }

  return source
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("")
}
