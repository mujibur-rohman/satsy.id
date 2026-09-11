"use client"

import { useEffect, useRef, useState } from "react"
import { cn } from "cn"

import { useI18n } from "@/components/locale-provider"
import { attachmentsApi } from "@/lib/api/attachments"
import type { Attachment } from "@/lib/api/types"
import { FILE_ICONS, hasPreview, iconKeyFor } from "@/lib/file-icons"

/**
 * Ikon berkas, atau fotonya sendiri kalau memang foto.
 *
 * Tautan bertanda tangannya diminta saat kartunya masuk layar, bukan saat
 * daftarnya dimuat: satu halaman bisa berisi tiga puluh berkas, dan meminta
 * tiga puluh tanda tangan untuk gambar yang belum tentu terlihat adalah
 * tiga puluh permintaan yang terbuang. Tautannya juga tidak pernah masuk
 * cache query — umurnya lima menit, dan ia mewakili berkas privat.
 */
export function FileThumbnail({
  file,
  className,
}: {
  file: Attachment
  className?: string
}) {
  const { t } = useI18n()
  const Icon = FILE_ICONS[iconKeyFor(file)]
  const holder = useRef<HTMLSpanElement>(null)
  const [source, setSource] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const previewable = hasPreview(file)

  useEffect(() => {
    if (!previewable || source || failed) return

    const node = holder.current

    if (!node) return

    let cancelled = false
    const load = async () => {
      try {
        const { url } = await attachmentsApi.downloadUrl(file.id)

        if (!cancelled) setSource(url)
      } catch {
        // Pratinjau yang gagal bukan kegagalan yang perlu diumumkan: ikonnya
        // tetap muncul, dan tombol unduh tetap bekerja.
        if (!cancelled) setFailed(true)
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect()
          void load()
        }
      },
      { rootMargin: "200px" }
    )

    observer.observe(node)

    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [file.id, previewable, source, failed])

  return (
    <span
      ref={holder}
      className={cn(
        "flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-secondary text-primary-text",
        className
      )}
    >
      {source ? (
        // Bukan `next/image`: sumbernya tautan bertanda tangan berumur pendek
        // ke bucket privat, jadi ia tidak bisa dioptimasi maupun di-cache.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={source}
          alt={t(`Pratinjau ${file.filename}`, `Preview of ${file.filename}`)}
          className="size-full object-cover"
          onError={() => {
            setSource(null)
            setFailed(true)
          }}
        />
      ) : (
        <Icon className="size-5" aria-hidden="true" />
      )}
    </span>
  )
}
