import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

/** Alasan kegagalan yang dikirim `failureUrl()` di API. */
const AUTH_ERRORS: Record<string, string> = {
  missing_code: "Masuk lewat Google nggak selesai. Coba lagi dari awal.",
  sign_in_failed: "Masuk lewat Google gagal. Coba lagi dari awal.",
  access_denied:
    "Kamu membatalkan izin di Google. Coba lagi kalau berubah pikiran.",
}

export function AuthErrorNotice({ reason }: { reason: string }) {
  return (
    <div className="mx-auto w-full max-w-5xl px-6 pt-6">
      <Alert variant="destructive">
        <AlertTitle>Masuk nggak jadi</AlertTitle>
        <AlertDescription>
          {AUTH_ERRORS[reason] ??
            "Masuk lewat Google gagal. Coba lagi dari awal."}
        </AlertDescription>
      </Alert>
    </div>
  )
}
