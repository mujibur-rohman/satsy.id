import { Badge } from "@/components/ui/badge"
import { translate, type SupportedLocale } from "@/lib/i18n"

export function ComingSoonBadge({
  locale,
  compact = false,
}: {
  locale: SupportedLocale
  compact?: boolean
}) {
  return (
    <Badge color="primary" variant="light" size={compact ? "sm" : "lg"} dot>
      {translate(locale, "Segera hadir", "Coming soon")}
    </Badge>
  )
}
