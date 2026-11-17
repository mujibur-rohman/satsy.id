"use client"
import {
  Avatar,
  ActionIcon,
  Group,
  Box,
  Text,
  Tooltip,
  Skeleton,
} from "@mantine/core"
import { LogOutIcon } from "lucide-react"
import { useLogout, useSession } from "@/hooks/use-session"
import { useI18n } from "@/components/locale-provider"
export function DashboardUser() {
  const { t } = useI18n()
  const { user } = useSession()
  const logout = useLogout()
  const initials = (user?.displayName ?? user?.email ?? "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase()
  return (
    <Group p="md" gap="sm" wrap="nowrap">
      <Avatar radius="xl" color="satsy" variant="light" size={36}>
        {initials}
      </Avatar>
      <Box miw={0} flex={1}>
        {user ? (
          <>
            <Text size="sm" fw={600} truncate>
              {user.displayName ?? user.email}
            </Text>
            <Text size="xs" c="dimmed" truncate>
              {user.email}
            </Text>
          </>
        ) : (
          <Skeleton h={30} />
        )}
      </Box>
      <Tooltip label={t("Keluar", "Sign out")}>
        <ActionIcon
          variant="subtle"
          color="warm"
          size={36}
          aria-label={t("Keluar", "Sign out")}
          loading={logout.isPending}
          onClick={() => logout.mutate()}
        >
          <LogOutIcon size={18} />
        </ActionIcon>
      </Tooltip>
    </Group>
  )
}
