import {
  ArrowDownIcon,
  BellRingIcon,
  CheckIcon,
  FileTextIcon,
  MessageCircleIcon,
} from "lucide-react"
import { translate, type SupportedLocale } from "@/lib/i18n"

type FollowUp = {
  label: string
  message?: string
  reply: string
  proactive?: boolean
}

export function LandingChatExample({
  locale,
  message,
  reply,
  outcome,
  followUp,
  attachment,
}: {
  locale: SupportedLocale
  message: string
  reply: string
  outcome: string
  followUp?: FollowUp
  attachment?: string
}) {
  const t = (id: string, en: string) => translate(locale, id, en)
  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-center gap-2 text-caption font-semibold text-primary-text">
        <MessageCircleIcon className="size-4" aria-hidden="true" />
        {t("01 · Bilang lewat chat", "01 · Tell Satsy in chat")}
      </div>
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="ml-auto max-w-[90%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-body text-primary-foreground">
          <p>
            <span className="sr-only">{t("Kamu: ", "You: ")}</span>
            {message}
          </p>
          {attachment && (
            <span className="mt-2 inline-flex max-w-full items-center gap-2 rounded-lg border border-primary-foreground/60 px-2 py-1 text-caption">
              <FileTextIcon className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{attachment}</span>
            </span>
          )}
        </div>
        <p className="mr-auto max-w-[90%] rounded-2xl rounded-bl-sm bg-secondary px-4 py-2.5 text-body text-secondary-foreground">
          <span className="sr-only">Satsy: </span>
          {reply}
        </p>
        {followUp && (
          <div className="flex flex-col gap-3 border-t border-border pt-4">
            <p className="flex items-center gap-2 text-caption text-muted-foreground">
              {followUp.proactive && (
                <BellRingIcon
                  className="size-4 text-primary-text"
                  aria-hidden="true"
                />
              )}
              {followUp.label}
            </p>
            {followUp.message && (
              <p className="ml-auto max-w-[90%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-body text-primary-foreground">
                <span className="sr-only">{t("Kamu: ", "You: ")}</span>
                {followUp.message}
              </p>
            )}
            <p
              className={`mr-auto max-w-[90%] rounded-2xl rounded-bl-sm px-4 py-2.5 text-body ${followUp.proactive ? "bg-success-tint text-success-text" : "bg-secondary text-secondary-foreground"}`}
            >
              <span className="sr-only">Satsy: </span>
              {followUp.reply}
            </p>
          </div>
        )}
      </div>
      <p className="my-3 flex items-center gap-2 text-caption text-success-text">
        <ArrowDownIcon className="size-4" aria-hidden="true" />
        <CheckIcon className="size-4" aria-hidden="true" />
        {t("02 · ", "02 · ")}
        {outcome}
      </p>
    </div>
  )
}
