"use client"

import { CalendarDaysIcon, BellRingIcon, ListTodoIcon } from "lucide-react"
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
      title="Biar harimu nggak ada yang kelewat."
      description="Satsy bisa nyapa duluan, jadi kamu nggak harus ingat semuanya sendirian."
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
      <div className="flex flex-col gap-6">
        <section
          aria-label="Isi ringkasan pagi"
          className="rounded-xl bg-secondary p-6"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-h2">Pagi lebih siap.</h2>
            <span className="text-label text-primary-text" data-numeric>
              07.00
            </span>
          </div>
          <ul className="flex flex-col gap-4">
            {[
              {
                icon: CalendarDaysIcon,
                text: "Agenda hari ini, biar tahu mulai dari mana.",
              },
              {
                icon: BellRingIcon,
                text: "Tagihan mendekati jatuh tempo, sebelum kelupaan.",
              },
              {
                icon: ListTodoIcon,
                text: "Tugas yang tertunda, biar nggak terlewat lagi.",
              },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-body">
                <Icon
                  className="mt-1 size-4 shrink-0 text-primary-text"
                  aria-hidden="true"
                />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </section>
        <p className="text-body text-muted-foreground">
          Sekali sehari, jam 7 pagi. Bisa dimatikan atau digeser kapan aja.
        </p>
      </div>
    </OnboardingShell>
  )
}
