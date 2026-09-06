import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"

/**
 * Rangka semua halaman di grup `(app)`. Tanpa maskot: layar padat data bukan
 * tempatnya (CLAUDE.md §Maskot) — yang boleh memakainya cuma empty state di
 * dalam halaman.
 */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <DashboardSidebar />

      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-border bg-background px-4">
          <SidebarTrigger className="min-h-11 min-w-11" />
          <span className="font-heading text-h3 text-foreground md:sr-only">
            Satsy
          </span>
        </header>

        <div className="flex flex-1 flex-col gap-8 px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
