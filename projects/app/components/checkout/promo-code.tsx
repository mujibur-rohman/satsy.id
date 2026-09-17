"use client"

import * as React from "react"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import { FieldError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/**
 * Tempat kode promo. Server belum punya kode promo, jadi setiap kode dijawab
 * jujur bahwa belum bisa dipakai — bukan "kode tidak valid", yang membuat
 * orang mengira salah ketik. Begitu endpoint-nya ada, ganti `apply` di sini
 * dan kirim potongannya ke ringkasan.
 */
export function PromoCode() {
  const { t } = useI18n()
  const [open, setOpen] = React.useState(false)
  const [code, setCode] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const inputId = React.useId()
  const errorId = React.useId()

  if (!open) {
    return (
      <Button
        variant="text"
        color="primary"
        className="h-11 w-fit px-0 text-label"
        onClick={() => setOpen(true)}
      >
        {t("Punya kode promo?", "Have a promo code?")}
      </Button>
    )
  }

  function apply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!code.trim()) return

    setError(t("Kode promo tidak ditemukan.", "Promo codes not found."))
  }

  return (
    <form onSubmit={apply} className="flex flex-col gap-2">
      <Label htmlFor={inputId} className="text-label text-foreground">
        {t("Kode promo", "Promo code")}
      </Label>
      <div className="flex gap-2">
        <Input
          id={inputId}
          value={code}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          placeholder={t("Contoh: SATSYHEMAT", "e.g. SATSYSAVE")}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => {
            setCode(event.target.value.toUpperCase())
            setError(null)
          }}
          className="h-11 uppercase"
        />
        <Button
          type="submit"
          variant="outlined"
          className="h-11 px-4"
          disabled={!code.trim()}
        >
          {t("Pakai", "Apply")}
        </Button>
      </div>
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </form>
  )
}
