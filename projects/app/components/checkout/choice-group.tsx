"use client"
import {
  Badge,
  Box,
  Group,
  Radio,
  SimpleGrid,
  type SimpleGridProps,
  Stack,
  Text,
  ThemeIcon,
} from "@mantine/core"
export interface Choice<T extends string> {
  value: T
  title: string
  description?: string
  aside?: React.ReactNode
  badge?: string
  icon?: React.ReactNode
}
export function ChoiceGroup<T extends string>({
  legend,
  name,
  value,
  onChange,
  options,
  className,
  columns = 1,
}: {
  legend: string
  name: string
  value: T
  onChange: (value: T) => void
  options: Choice<T>[]
  className?: string
  columns?: SimpleGridProps["cols"]
}) {
  return (
    <Radio.Group
      name={name}
      value={value}
      onChange={(next) => onChange(next as T)}
      label={legend}
      classNames={{ label: "mb-3 text-h3" }}
    >
      <SimpleGrid cols={columns} spacing="sm" className={className}>
        {options.map((option) => (
          <Radio.Card
            key={option.value}
            value={option.value}
            className="workspace-choice-card"
            radius="md"
            p="md"
          >
            <Group wrap="nowrap" gap="sm" className="workspace-choice-content">
              <Radio.Indicator />
              {option.icon && (
                <ThemeIcon variant="light" color="warm" size={36}>
                  {option.icon}
                </ThemeIcon>
              )}
              <Box flex={1} miw={0}>
                <Group gap="xs">
                  <Text size="sm" fw={600}>
                    {option.title}
                  </Text>
                  {option.badge && (
                    <Badge size="xs" color="green" variant="light">
                      {option.badge}
                    </Badge>
                  )}
                </Group>
                {option.description && (
                  <Text size="xs" c="dimmed" mt={4}>
                    {option.description}
                  </Text>
                )}
              </Box>
              {option.aside && (
                <Stack gap={0} className="workspace-choice-aside">
                  {option.aside}
                </Stack>
              )}
            </Group>
          </Radio.Card>
        ))}
      </SimpleGrid>
    </Radio.Group>
  )
}
