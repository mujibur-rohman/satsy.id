"use client"

import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import {
  CheckCheckIcon,
  ChevronLeftIcon,
  EllipsisVerticalIcon,
  MicIcon,
  PaperclipIcon,
  PhoneIcon,
  PlusIcon,
  SmileIcon,
  VideoIcon,
} from "lucide-react"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Message, MessageContent } from "@/components/ui/message"
import { translate, type SupportedLocale } from "@/lib/i18n"

/** An illustrative, responsive transcript. The composer is decorative. */
export function LandingWhatsappChat({
  locale,
  message,
  reply,
  conversationKey,
  feature,
}: {
  locale: SupportedLocale
  message: string
  reply: string
  conversationKey: string
  feature: string
}) {
  const t = (id: string, en: string) => translate(locale, id, en)
  const reduceMotion = useReducedMotion()
  const structured = reply.includes("\n")
  const [title, ...detail] = reply.split("\n")
  return (
    <div
      className="landing-whatsapp"
      data-feature={feature}
      role="group"
      aria-label={t("Contoh chat WhatsApp", "WhatsApp chat example")}
    >
      <div className="landing-whatsapp-header">
        <ChevronLeftIcon size={21} strokeWidth={1.6} aria-hidden="true" />
        <span className="landing-whatsapp-avatar" aria-hidden="true">
          S
        </span>
        <div className="landing-whatsapp-contact">
          <strong>Satsy</strong>
          <span>{t("Asisten pribadi", "Personal assistant")}</span>
        </div>
        <div className="landing-whatsapp-tools" aria-hidden="true">
          <VideoIcon size={20} strokeWidth={1.5} />
          <PhoneIcon size={18} strokeWidth={1.5} />
          <EllipsisVerticalIcon size={20} />
        </div>
      </div>
      <div
        className="landing-whatsapp-body"
        aria-live="polite"
        aria-atomic="true"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={conversationKey}
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.14 }}
            className="landing-demo-messages"
          >
            <Message align="end">
              <MessageContent>
                <Bubble align="end" variant="tinted">
                  <BubbleContent>
                    <span className="sr-only">{t("Kamu: ", "You: ")}</span>
                    <p>{message}</p>
                    <span className="landing-whatsapp-time" aria-hidden="true">
                      09.41
                      <CheckCheckIcon size={15} />
                    </span>
                  </BubbleContent>
                </Bubble>
              </MessageContent>
            </Message>
            <Message>
              <MessageContent>
                <Bubble variant="outline">
                  <BubbleContent>
                    <span className="sr-only">Satsy: </span>
                    {structured ? (
                      <>
                        <strong>{title}</strong>
                        <p className="whitespace-pre-line">
                          {detail.join("\n").trim()}
                        </p>
                      </>
                    ) : (
                      <p>{reply}</p>
                    )}
                    <span className="landing-whatsapp-time" aria-hidden="true">
                      09.41
                    </span>
                  </BubbleContent>
                </Bubble>
              </MessageContent>
            </Message>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="landing-whatsapp-composer" aria-hidden="true">
        <div>
          <SmileIcon size={20} strokeWidth={1.5} />
          <span>{t("Pesan", "Message")}</span>
          <PaperclipIcon size={20} strokeWidth={1.5} />
          <PlusIcon size={20} strokeWidth={1.5} />
        </div>
        <span className="landing-whatsapp-mic">
          <MicIcon size={21} />
        </span>
      </div>
    </div>
  )
}
