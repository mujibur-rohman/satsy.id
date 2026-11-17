import { Skeleton } from "@/components/mantine/primitives"

export default function Loading() {
  return (
    <div
      className="flex max-w-3xl flex-col gap-6"
      aria-label="Memuat pengaturan"
    >
      <Skeleton className="h-10 w-56" />
      <Skeleton className="h-5 w-full max-w-xl" />
      <Skeleton className="h-72 w-full rounded-xl" />
    </div>
  )
}
