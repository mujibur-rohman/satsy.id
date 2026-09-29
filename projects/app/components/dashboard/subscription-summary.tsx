"use client"

import * as React from "react"
import { TriangleAlertIcon } from "lucide-react"

import { StorageMeter } from "@/components/dashboard/energy-meter"
import {
  CompoundAlert,
  CompoundAlertDescription,
  CompoundAlertTitle,
} from "@/components/ui/compound-alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  useBilling,
  useCancelPlan,
  useResumePlan,
  useTestPlan,
} from "@/hooks/use-billing"
import { useSession } from "@/hooks/use-session"
import type { UpgradeQuote, UserPlan } from "@/lib/api/types"
import { formatDate, formatRupiah } from "@/lib/format"
import { planName } from "@/lib/plans"
import { useI18n } from "@/components/locale-provider"
import { Button, buttonVariants } from "@/components/ui/button"
import { checkoutRoute } from "@/lib/routes"
import Link from "next/link"

export function SubscriptionSummary() {
  const { locale, t } = useI18n()
  const { user } = useSession()
  const { data: billing, isPending, isError } = useBilling()

  if (isPending) {
    return <Skeleton className="rounded-card h-96 w-full" />
  }

  if (isError) {
    return (
      <p className="text-body text-destructive-text">
        {t(
          "Data langganan belum bisa diambil. Muat ulang halaman ini.",
          "Subscription data could not be loaded. Reload this page."
        )}
      </p>
    )
  }

  const plan: UserPlan = user?.plan ?? "free"
  const until = user?.planExpiresAt ?? billing.subscription?.currentPeriodEnd
  const canceled =
    plan !== "free" && Boolean(billing.subscription?.cancelAtPeriodEnd)

  return (
    <div className="flex flex-col gap-6">
      {billing.storagePurgeAt ? (
        <CompoundAlert variant="destructive">
          <TriangleAlertIcon />
          <div>
            <CompoundAlertTitle>
              {t(
                "File-mu melebihi 50 MB paket Gratis",
                "Your files are over Free's 50 MB"
              )}
            </CompoundAlertTitle>
            <CompoundAlertDescription>
              {t(
                `Pada ${formatDate(billing.storagePurgeAt, user?.timezone)}, file paling lama dihapus permanen sampai sisanya muat. Hapus sebagian file, atau upgrade sebelum tanggal itu untuk menyimpan semuanya.`,
                `On ${formatDate(billing.storagePurgeAt, user?.timezone, locale)}, your oldest files are permanently deleted until the rest fits. Delete some files, or upgrade before then to keep them all.`
              )}
            </CompoundAlertDescription>
          </div>
        </CompoundAlert>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-3">
            <CardTitle className="text-h2">{planName(plan, locale)}</CardTitle>
            {canceled ? (
              <Badge variant="outline">{t("Dibatalkan", "Cancelled")}</Badge>
            ) : billing.subscription?.status === "past_due" ? (
              <Badge variant="light" color="error">
                {t("Perlu diperpanjang", "Renewal needed")}
              </Badge>
            ) : null}
          </div>
          <CardDescription>
            {canceled && until
              ? t(
                  `Berakhir ${formatDate(until, user?.timezone)}, lalu akun turun ke Gratis. Tidak ada tagihan lagi.`,
                  `Ends ${formatDate(until, user?.timezone, locale)}, then your account moves to Free. Nothing more will be charged.`
                )
              : plan === "free"
                ? t(
                    `Small ${formatRupiah(billing.prices.small_monthly)} sebulan: 100 energy, WhatsApp dan Telegram, file 5 GB, serta sinkron Google Calendar.`,
                    `Small ${formatRupiah(billing.prices.small_monthly, locale)} a month: 100 energy, WhatsApp and Telegram, 5 GB of files, and Google Calendar sync.`
                  )
                : plan === "small"
                  ? t(
                      `${until ? `Berlaku sampai ${formatDate(until, user?.timezone)}. ` : ""}Pro ${formatRupiah(billing.prices.pro_monthly)} memberi 300 energy sebulan dan file 15 GB.`,
                      `${until ? `Valid until ${formatDate(until, user?.timezone, locale)}. ` : ""}Pro ${formatRupiah(billing.prices.pro_monthly, locale)} gives 300 energy a month and 15 GB of files.`
                    )
                  : plan === "pro"
                    ? t(
                        `${until ? `Berlaku sampai ${formatDate(until, user?.timezone)}. ` : ""}Max ${formatRupiah(billing.prices.max_monthly)} memberi 1.300 energy sebulan dan file 35 GB.`,
                        `${until ? `Valid until ${formatDate(until, user?.timezone, locale)}. ` : ""}Max ${formatRupiah(billing.prices.max_monthly, locale)} gives 1,300 energy a month and 35 GB of files.`
                      )
                    : until
                      ? t(
                          `Berlaku sampai ${formatDate(until, user?.timezone)}.`,
                          `Valid until ${formatDate(until, user?.timezone, locale)}.`
                        )
                      : t("Aktif.", "Active.")}
          </CardDescription>
        </CardHeader>

        {billing.configured ? (
          <CardContent>
            <PlanActions
              plan={plan}
              until={until ?? null}
              timeZone={user?.timezone}
              canceled={canceled}
              upgrade={billing.upgrade}
              renewPeriod={
                billing.subscription?.plan.endsWith("_yearly")
                  ? "yearly"
                  : "monthly"
              }
            />
          </CardContent>
        ) : (
          <CardContent className="flex flex-col gap-5">
            {plan !== "free" ? (
              <PlanActions
                plan={plan}
                until={until ?? null}
                timeZone={user?.timezone}
                canceled={canceled}
                upgrade={null}
                renewPeriod="monthly"
                cancelOnly
              />
            ) : null}
            <p className="text-caption text-muted-foreground">
              {t(
                "Pembayaran belum aktif. Untuk testing, kamu bisa mengganti paket langsung di sini.",
                "Payments are not active. For testing, you can change your plan directly here."
              )}
            </p>
            <TestPlanControls currentPlan={plan} />
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-h3">
            {t("Penyimpanan file", "File storage")}
          </CardTitle>
          <CardDescription>
            {t(
              "Pemakaian file mengikuti kapasitas paketmu.",
              "File usage follows your plan's storage allowance."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <StorageMeter storage={billing.storage} />
        </CardContent>
      </Card>
    </div>
  )
}

/**
 * F11 §4: tidak ada perpanjangan otomatis, jadi tombolnya harus selalu ada di
 * sini. Pro naik ke Max membayar selisih untuk sisa harinya (F11 §8), jadi
 * tawarannya boleh muncul kapan pun selama server memberi harganya.
 */
function PlanActions({
  plan,
  until,
  timeZone,
  canceled,
  upgrade,
  renewPeriod,
  cancelOnly = false,
}: {
  plan: UserPlan
  until: string | null
  timeZone?: string
  canceled: boolean
  upgrade: UpgradeQuote | null
  renewPeriod: "monthly" | "yearly"
  /** Mode uji: perpanjang dan upgrade lewat tombol uji, batal tetap di sini. */
  cancelOnly?: boolean
}) {
  const { locale, t } = useI18n()
  const [now] = React.useState(() => Date.now())
  const endsSoon = !until || new Date(until).getTime() - now < 7 * 86_400_000
  const running = until !== null && new Date(until).getTime() > now

  if (plan !== "free") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {canceled && running ? <ResumeButton /> : null}
        {cancelOnly ? null : (
          <Link
            href={checkoutRoute(plan, renewPeriod)}
            className={buttonVariants({
              variant: canceled && running ? "outlined" : "filled",
            })}
          >
            {t(
              `Perpanjang ${planName(plan, "id-ID")}`,
              `Renew ${planName(plan, "en-US")}`
            )}
          </Link>
        )}
        {cancelOnly || plan !== "pro" ? null : upgrade ? (
          <Link
            href={checkoutRoute("max", renewPeriod)}
            className={buttonVariants({ variant: "outlined" })}
          >
            {t(
              `Upgrade ke Max · ${formatRupiah(upgrade.amountIdr)}`,
              `Upgrade to Max · ${formatRupiah(upgrade.amountIdr, locale)}`
            )}
          </Link>
        ) : endsSoon ? (
          <Link
            href={checkoutRoute("max")}
            className={buttonVariants({ variant: "outlined" })}
          >
            {t("Pindah ke Max", "Switch to Max")}
          </Link>
        ) : null}
        {!canceled && running && until ? (
          <CancelPlanButton plan={plan} until={until} timeZone={timeZone} />
        ) : null}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Link href={checkoutRoute("small")} className={buttonVariants()}>
        {t("Langganan Small", "Subscribe to Small")}
      </Link>
      <Link
        href={checkoutRoute("pro")}
        className={buttonVariants({ variant: "outlined" })}
      >
        {t("Langganan Pro", "Subscribe to Pro")}
      </Link>
      <Link
        href={checkoutRoute("max")}
        className={buttonVariants({ variant: "outlined" })}
      >
        {t("Pilih Max", "Choose Max")}
      </Link>
    </div>
  )
}

function ResumeButton() {
  const { t } = useI18n()
  const resume = useResumePlan()

  return (
    <Button disabled={resume.isPending} onClick={() => resume.mutate()}>
      {t("Lanjutkan langganan", "Resume subscription")}
    </Button>
  )
}

/**
 * Tidak ada refund, dan konsekuensinya dinyatakan sebelum mengonfirmasi,
 * bukan sesudahnya (F11 §8): kapan berhentinya, dan apa yang ikut berhenti.
 */
function CancelPlanButton({
  plan,
  until,
  timeZone,
}: {
  plan: "small" | "pro" | "max"
  until: string
  timeZone?: string
}) {
  const { locale, t } = useI18n()
  const cancel = useCancelPlan()
  const [open, setOpen] = React.useState(false)
  const name = planName(plan, locale)
  const date = formatDate(until, timeZone, locale)

  return (
    <>
      <Button
        variant="text"
        className="text-muted-foreground sm:ml-auto"
        onClick={() => setOpen(true)}
      >
        {t("Batalkan langganan", "Cancel subscription")}
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (!cancel.isPending) setOpen(next)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(`Batalkan ${name}?`, `Cancel ${name}?`)}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                `${name} tetap aktif sampai ${date}. Setelah itu akun langsung turun ke Gratis tanpa masa tenggang: WhatsApp berhenti, energy jadi 20 per bulan, dan kalau file-mu lebih dari 50 MB, file paling lama dihapus 7 hari kemudian sampai muat. Pembayaran yang sudah masuk tidak dikembalikan. Kamu bisa melanjutkan langganan lagi sebelum tanggal itu.`,
                `${name} stays active until ${date}. After that your account moves straight to Free with no grace period: WhatsApp stops, energy drops to 20 a month, and if your files are over 50 MB, the oldest are deleted 7 days later until the rest fits. Payments already made aren't refunded. You can resume before that date.`
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancel.isPending}>
              {t("Tetap berlangganan", "Keep subscription")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="light"
              color="error"
              disabled={cancel.isPending}
              onClick={() =>
                cancel.mutate(undefined, { onSuccess: () => setOpen(false) })
              }
            >
              {t("Batalkan langganan", "Cancel subscription")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function TestPlanControls({ currentPlan }: { currentPlan: UserPlan }) {
  const { t } = useI18n()
  const changePlan = useTestPlan()
  const plans =
    currentPlan === "free"
      ? ["small", "pro", "max"]
      : ["free", "small", "pro", "max"]
  const available = plans.filter((plan) => plan !== currentPlan)

  return (
    <div className="mt-5 flex flex-wrap gap-2">
      {available.map((plan) =>
        plan === "free" ? (
          <Button
            key={plan}
            variant="outlined"
            disabled={changePlan.isPending}
            onClick={() => changePlan.mutate("free")}
          >
            {t("Putus plan", "Disconnect plan")}
          </Button>
        ) : (
          // Paket berbayar lewat checkout, sama seperti dari onboarding.
          <Link
            key={plan}
            href={checkoutRoute(plan as "small" | "pro" | "max")}
            className={buttonVariants({ variant: "light" })}
          >
            {t(
              `Pakai ${planName(plan, "id-ID")}`,
              `Use ${planName(plan, "en-US")}`
            )}
          </Link>
        )
      )}
    </div>
  )
}
