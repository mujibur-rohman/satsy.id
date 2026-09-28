import { BellRingIcon, Repeat2Icon } from "lucide-react"
import { LandingChatExample } from "@/components/landing/landing-chat-example"
import { LandingDashboardFrame } from "@/components/landing/landing-dashboard-frame"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function LandingChatPreview({ locale }: { locale: SupportedLocale }) {
  const t = (id: string, en: string) => translate(locale, id, en)
  return (
    <div className="min-w-0">
      <LandingChatExample
        locale={locale}
        message={t(
          "Ingetin bayar internet setiap tanggal 5 jam 9 pagi",
          "Remind me to pay for internet on the 5th of each month at 9 AM"
        )}
        reply={t(
          "Siap, aku ingatkan setiap tanggal 5 pukul 09.00.",
          "Got it. I'll remind you on the 5th of each month at 9 AM."
        )}
        outcome={t(
          "Pengingat masuk ke dashboard",
          "Reminder appears in your dashboard"
        )}
        followUp={{
          label: t("Saat waktunya tiba", "When it's time"),
          reply: t(
            "Pengingat: sekarang pukul 09.00, waktunya bayar internet.",
            "Reminder: it's 9 AM, time to pay for internet."
          ),
          proactive: true,
        }}
      />
      <LandingDashboardFrame locale={locale} feature="reminders">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-h3 text-foreground">
              {t("Pengingat", "Reminders")}
            </h3>
            <p className="mt-1 text-caption text-muted-foreground">
              {t("Yang akan datang", "Coming up")}
            </p>
          </div>
          <span className="rounded-full bg-secondary px-3 py-1 text-caption text-foreground">
            {t("Semua · 3", "All · 3")}
          </span>
        </div>
        <div className="mt-5 divide-y divide-border border-y border-border">
          {[
            {
              title: t("Bayar internet", "Pay for internet"),
              when: t("Setiap tanggal 5 · 09.00", "Every 5th · 9 AM"),
              fresh: true,
            },
            {
              title: t("Follow-up proposal", "Follow up on proposal"),
              when: t("Besok · 10.00", "Tomorrow · 10 AM"),
            },
            {
              title: t("Cek langganan aplikasi", "Review app subscriptions"),
              when: t("Setiap bulan · 08.00", "Every month · 8 AM"),
            },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3 py-3">
              <span
                className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${item.fresh ? "bg-success-tint text-success-text" : "bg-secondary text-muted-foreground"}`}
              >
                <BellRingIcon className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-label text-foreground">{item.title}</p>
                <p className="mt-1 flex items-center gap-1 text-caption text-muted-foreground">
                  <Repeat2Icon className="size-3" aria-hidden="true" />
                  {item.when}
                </p>
              </div>
              {item.fresh && (
                <span className="text-caption text-success-text">
                  {t("Baru", "New")}
                </span>
              )}
            </div>
          ))}
        </div>
      </LandingDashboardFrame>
    </div>
  )
}
