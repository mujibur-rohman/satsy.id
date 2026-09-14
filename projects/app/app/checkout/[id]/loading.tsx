import { Skeleton } from "@/components/ui/skeleton"

export default function Loading() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-4 py-4 sm:gap-8 sm:px-8 sm:py-8">
      <Skeleton className="h-11 w-48" />
      <Skeleton className="h-[560px] w-full rounded-3xl" />
    </main>
  )
}
