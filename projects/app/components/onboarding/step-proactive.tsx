"use client"

import { Mascot } from "@/components/mascot"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useProactiveConsent } from "@/hooks/use-onboarding"
import { OnboardingShell } from "./onboarding-shell"

/**
 * F01 §4.4. Default mati: persetujuan harus tindakan aktif, bukan kotak
 * tercentang yang dilewati (06 §3). Kedua tombol punya bobot yang sama —
 * "Nanti aja" tidak dibuat kecil atau samar.
 */
export function StepProactive() {
  const consent = useProactiveConsent()
  const pending = consent.isPending

  return (
    <OnboardingShell
      step="proactive"
      title="Ini yang bikin satsy beda dari aplikasi catatan biasa"
      actions={
        <>
          <Button
            variant="outline"
            onClick={() => consent.mutate(false)}
            disabled={pending}
          >
            {pending && consent.variables === false ? (
              <Spinner data-icon="inline-start" />
            ) : null}
            Nanti aja
          </Button>
          <Button onClick={() => consent.mutate(true)} disabled={pending}>
            {pending && consent.variables === true ? (
              <Spinner data-icon="inline-start" />
            ) : null}
            Boleh, nyalakan
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:gap-8">
        <Mascot pose="morning" size={148} decorative className="shrink-0" />
        <div className="flex max-w-[70ch] flex-col gap-4 text-body-lg">
          <p>
            Aku bisa nyapa kamu tiap pagi — ringkasan agenda hari itu, tagihan
            yang mau jatuh tempo, tugas yang kelamaan nggak gerak.
          </p>
          <p className="text-muted-foreground">
            Sekali sehari, jam 7 pagi. Bisa dimatikan atau digeser kapan aja.
          </p>
        </div>
      </div>
    </OnboardingShell>
  )
}
