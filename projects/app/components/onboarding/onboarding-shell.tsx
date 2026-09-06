import { cn } from "@/lib/utils"
import { ONBOARDING_STEPS, type OnboardingStep } from "@/lib/api/types"

/**
 * Kerangka yang sama untuk keempat layar F01 §4: satu kolom, satu pertanyaan,
 * aksi di bawah. Layarnya berganti, bingkainya tidak — supaya pengguna tahu dia
 * masih di alur yang sama.
 */
export function OnboardingShell({
  step,
  title,
  description,
  children,
  actions,
}: {
  step: OnboardingStep
  title: string
  description?: string
  children: React.ReactNode
  actions: React.ReactNode
}) {
  return (
    <div className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-8 px-6 py-12">
      <StepIndicator step={step} />

      <header className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">{title}</h1>
        {description ? (
          <p className="max-w-[70ch] text-body text-muted-foreground">
            {description}
          </p>
        ) : null}
      </header>

      <div className="flex-1">{children}</div>

      <footer className="flex flex-wrap items-center justify-end gap-3">
        {actions}
      </footer>
    </div>
  )
}

/**
 * Warna saja tidak boleh jadi satu-satunya penanda, jadi posisinya juga
 * disebut dengan angka.
 */
function StepIndicator({ step }: { step: OnboardingStep }) {
  const current = ONBOARDING_STEPS.indexOf(step)

  return (
    <div className="flex flex-col gap-2">
      <p className="text-caption text-faint-foreground" data-numeric>
        Langkah {current + 1} dari {ONBOARDING_STEPS.length}
      </p>
      <ol className="flex gap-2" aria-hidden="true">
        {ONBOARDING_STEPS.map((name, index) => (
          <li
            key={name}
            className={cn(
              "h-1 flex-1 rounded-4xl",
              index <= current ? "bg-primary" : "bg-border"
            )}
          />
        ))}
      </ol>
    </div>
  )
}
