"use client"

import { ChevronDownIcon } from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import type { PaymentInstruction } from "@/lib/api/types"

/**
 * Langkah bayar dari Tripay, per aplikasi atau ATM. `<details>` bawaan: bisa
 * dibuka dengan keyboard dan pembaca layar tanpa ditiru ulang.
 */
export function PaymentInstructions({
  instructions,
}: {
  instructions: PaymentInstruction[]
}) {
  const { t } = useI18n()

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-h3 text-foreground">
        {t("Cara bayar", "How to pay")}
      </h2>
      <div className="flex flex-col divide-y divide-border rounded-xl border border-border">
        {instructions.map((instruction, index) => (
          <details
            key={instruction.title}
            open={index === 0}
            className="group px-4"
          >
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-label font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
              {instruction.title}
              <ChevronDownIcon
                className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </summary>
            <ol className="flex list-decimal flex-col gap-2 pb-4 pl-5 text-label text-muted-foreground marker:text-faint-foreground">
              {instruction.steps.map((step, stepIndex) => (
                <li key={stepIndex}>{step}</li>
              ))}
            </ol>
          </details>
        ))}
      </div>
    </section>
  )
}
