"use client"

import { Button, Group, Text } from "@mantine/core"
import { notifications, type NotificationData } from "@mantine/notifications"

type ToastOptions = {
  id?: string | number
  description?: React.ReactNode
  duration?: number
  action?: { label: string; onClick: () => void | Promise<void> }
}
const show = (
  message: React.ReactNode,
  color: string,
  options?: ToastOptions
) =>
  notifications.show({
    id: options?.id?.toString(),
    title: options?.description ? message : undefined,
    message: options?.action ? (
      <Group justify="space-between" wrap="nowrap">
        <Text size="sm">{options.description ?? message}</Text>
        <Button
          size="xs"
          variant="light"
          onClick={() => {
            void options.action?.onClick()
          }}
        >
          {options.action.label}
        </Button>
      </Group>
    ) : (
      (options?.description ?? message)
    ),
    color,
    autoClose: options?.duration ?? 4500,
    withBorder: true,
  } satisfies NotificationData)

export const toast = Object.assign(
  (message: React.ReactNode, options?: ToastOptions) =>
    show(message, "satsy", options),
  {
    success: (message: React.ReactNode, options?: ToastOptions) =>
      show(message, "green", options),
    error: (message: React.ReactNode, options?: ToastOptions) =>
      show(message, "red", options),
    info: (message: React.ReactNode, options?: ToastOptions) =>
      show(message, "satsy", options),
    warning: (message: React.ReactNode, options?: ToastOptions) =>
      show(message, "yellow", options),
    dismiss: (id?: string | number) =>
      id === undefined
        ? notifications.clean()
        : notifications.hide(id.toString()),
  }
)
