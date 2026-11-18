"use client"
import Link from "@/components/app-link"
import { ArrowUpRightIcon, BellRingIcon, ListTodoIcon } from "lucide-react"
import {
  Box,
  Group,
  Paper,
  RingProgress,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  ThemeIcon,
  UnstyledButton,
} from "@mantine/core"
import { useI18n } from "@/components/locale-provider"
import { ROUTES } from "@/lib/routes"
export function TodaySummary({
  ready,
  done,
  left,
  reminders,
  tasks,
}: {
  ready: boolean
  done: number
  left: number
  reminders: { open: number; snoozed: number; priority: number }
  tasks: { open: number; doing: number }
}) {
  const { t } = useI18n()
  const total = done + left
  const progress = total ? Math.round((done / total) * 100) : 0
  const rows = [
    {
      href: ROUTES.reminders,
      icon: BellRingIcon,
      label: t("Pengingat belum selesai", "Open reminders"),
      value: reminders.open,
      detail: t(
        `${reminders.snoozed} ditunda · ${reminders.priority} prioritas tinggi`,
        `${reminders.snoozed} snoozed · ${reminders.priority} high priority`
      ),
    },
    {
      href: ROUTES.tasks,
      icon: ListTodoIcon,
      label: t("Pekerjaan aktif", "Active work"),
      value: tasks.open,
      detail: t(
        `${tasks.doing} sedang dikerjakan`,
        `${tasks.doing} in progress`
      ),
    },
  ]
  return (
    <Paper
      component="section"
      withBorder
      p={{ base: "md", sm: 20 }}
      className="workspace-summary"
      aria-label={t("Ringkasan dashboard", "Dashboard summary")}
    >
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing={18}>
        <Group gap="md" wrap="nowrap" className="workspace-summary-progress">
          <RingProgress
            size={68}
            thickness={5}
            roundCaps
            sections={[{ value: ready ? progress : 0, color: "satsy.5" }]}
            label={
              <Text ta="center" fw={700} size="lg">
                {ready ? `${progress}%` : "…"}
              </Text>
            }
            aria-label={t("Progres hari ini", "Today's progress")}
          />
          <Stack gap={4}>
            <Text size="sm" c="dimmed">
              {t("Ritme hari ini", "Today's rhythm")}
            </Text>
            {ready ? (
              <Text size="lg" fw={650}>
                {done}
                <Text component="span" size="sm" c="dimmed" fw={400}>
                  {" "}
                  / {total} {t("selesai", "done")}
                </Text>
              </Text>
            ) : (
              <Skeleton h={24} w={90} />
            )}
            <Text size="xs" c="dimmed">
              {!total
                ? t("Belum ada agenda hari ini", "Nothing scheduled today")
                : left
                  ? t(`${left} agenda tersisa`, `${left} items remaining`)
                  : t("Semua beres hari ini", "All done for today")}
            </Text>
          </Stack>
        </Group>
        {rows.map(({ icon: Icon, ...row }) => (
          <UnstyledButton
            key={row.href}
            component={Link}
            href={row.href}
            className="workspace-summary-link"
          >
            <Stack gap={10}>
              <Group justify="space-between">
                <ThemeIcon variant="light" color="satsy" radius="md" size={34}>
                  <Icon size={18} />
                </ThemeIcon>
                <ArrowUpRightIcon size={16} aria-hidden="true" />
              </Group>
              <Box>
                <Text size="sm" c="dimmed">
                  {row.label}
                </Text>
                {ready ? (
                  <Text fw={650} size="24px" lh={1.4} className="tabular-nums">
                    {row.value}
                  </Text>
                ) : (
                  <Skeleton h={32} w={50} mt={4} />
                )}
              </Box>
              <Text size="xs" c="dimmed">
                {row.detail}
              </Text>
            </Stack>
          </UnstyledButton>
        ))}
      </SimpleGrid>
    </Paper>
  )
}
