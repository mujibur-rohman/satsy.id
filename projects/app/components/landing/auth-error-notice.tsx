import {
  CompoundAlert,
  CompoundAlertDescription,
  CompoundAlertTitle,
} from "@/components/ui/compound-alert"
import { translate, type SupportedLocale } from "@/lib/i18n"

/** Alasan kegagalan yang dikirim `failureUrl()` di API. */
const AUTH_ERRORS: Record<string, [string, string]> = {
  missing_code: [
    "Masuk lewat Google nggak selesai. Coba lagi dari awal.",
    "Google sign-in was not completed. Please start again.",
  ],
  sign_in_failed: [
    "Masuk lewat Google gagal. Coba lagi dari awal.",
    "Google sign-in failed. Please start again.",
  ],
  access_denied: [
    "Kamu membatalkan izin di Google. Coba lagi kalau berubah pikiran.",
    "You cancelled the Google permission request. Try again when you're ready.",
  ],
}

export function AuthErrorNotice({
  reason,
  locale,
}: {
  reason: string
  locale: SupportedLocale
}) {
  const message = AUTH_ERRORS[reason] ?? AUTH_ERRORS.sign_in_failed

  return (
    <div className="mx-auto w-full max-w-5xl px-6 pt-6">
      <CompoundAlert variant="destructive">
        <div>
          <CompoundAlertTitle>
            {translate(locale, "Masuk nggak jadi", "Sign-in didn't work")}
          </CompoundAlertTitle>
          <CompoundAlertDescription>
            {translate(locale, ...message)}
          </CompoundAlertDescription>
        </div>
      </CompoundAlert>
    </div>
  )
}
