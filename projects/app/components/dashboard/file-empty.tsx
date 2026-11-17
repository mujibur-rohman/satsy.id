"use client"

import { useI18n } from "@/components/locale-provider"
import { Mascot } from "@/components/mascot"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/mantine/primitives"

/**
 * Folder kosong dan pencarian nihil adalah dua keadaan berbeda.
 *
 * Yang pertama butuh maskot dan ajakan: belum ada apa-apa, dan orangnya perlu
 * tahu caranya mengisi. Yang kedua tidak — maskot di atas hasil pencarian yang
 * kosong terbaca seperti merayakan kegagalan menemukan sesuatu.
 */
export function FileEmpty({ searching }: { searching: boolean }) {
  const { t } = useI18n()

  return (
    <Empty>
      <EmptyHeader>
        {searching ? null : (
          <Mascot
            pose="documents"
            size={140}
            decorative
            className="h-28 w-auto"
          />
        )}
        <EmptyTitle>
          {searching
            ? t("Nggak ada yang cocok", "Nothing matches")
            : t("Folder ini masih kosong", "This folder is empty")}
        </EmptyTitle>
        <EmptyDescription>
          {searching
            ? t(
                "Coba kata lain, atau cari dari nama filenya.",
                "Try another word, or search by file name."
              )
            : t(
                "Kirim voice note, foto struk, atau PDF ke Satsy lewat chat — semuanya mendarat di folder yang sesuai. Kamu juga bisa unggah sendiri dari sini.",
                "Send satsy a voice note, receipt photo, or PDF in chat — each one lands in the folder for its kind. You can also upload here yourself."
              )}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}
