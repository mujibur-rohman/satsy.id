import Image from "next/image"

import { cn } from "@/lib/utils"

/**
 * Mockup HP hasil `npm run assets:phones`. Latarnya sudah transparan, jadi
 * bayangannya pakai drop-shadow yang mengikuti bingkai HP.
 */
const PHONES = {
  files: { width: 715, height: 1421 },
  photos: { width: 737, height: 1444 },
  pdf: { width: 739, height: 1447 },
  downloader: { width: 693, height: 1387 },
} as const

export type PhoneMockup = keyof typeof PHONES

export function PhonePreview({
  mockup,
  alt,
  caption,
  preload = false,
  className,
}: {
  mockup: PhoneMockup
  alt: string
  caption: string
  preload?: boolean
  className?: string
}) {
  const { width, height } = PHONES[mockup]

  return (
    <figure className={cn("flex flex-col items-center gap-4", className)}>
      <Image
        src={`/landing/phone-${mockup}.webp`}
        alt={alt}
        width={width}
        height={height}
        sizes="(max-width: 767px) 256px, 288px"
        preload={preload}
        className="h-auto w-full drop-shadow-phone"
      />
      <figcaption className="text-center text-caption text-muted-foreground">
        {caption}
      </figcaption>
    </figure>
  )
}
