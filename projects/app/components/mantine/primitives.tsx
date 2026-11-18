"use client"

/* Legacy prop names are consumed here while Mantine owns rendering and interaction. */
/* eslint @typescript-eslint/no-unused-vars: ["warn", { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" }] */

import * as React from "react"
import {
  ActionIcon,
  Alert,
  Badge as MantineBadge,
  Box,
  Button as MantineButton,
  Checkbox as MantineCheckbox,
  Divider,
  Fieldset,
  Group,
  Input as MantineInput,
  Loader,
  Paper,
  Progress,
  Radio,
  Skeleton as MantineSkeleton,
  Stack,
  Text,
  Textarea as MantineTextarea,
  TextInput,
  ThemeIcon,
  Title,
} from "@mantine/core"
import { cn } from "@/lib/utils"

export const ButtonVariant = {
  Filled: "filled",
  Light: "light",
  Outlined: "outlined",
  Text: "text",
} as const
export const ButtonColor = {
  DefaultGray: "default-gray",
  Primary: "primary",
  Error: "error",
} as const
export const ButtonSize = {
  XL: "xl",
  LG: "lg",
  MD: "md",
  SM: "sm",
  XS: "xs",
} as const
type ButtonProps = Omit<React.ComponentPropsWithoutRef<"button">, "color"> & {
  variant?:
    | "filled"
    | "light"
    | "outlined"
    | "text"
    | "outline"
    | "default"
    | "ghost"
    | "destructive"
    | null
  color?: "default-gray" | "primary" | "error" | null
  size?: "xs" | "sm" | "md" | "lg" | "xl" | null
  iconOnly?: boolean | null
  loading?: boolean | null
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
}
const variants = {
  filled: "filled",
  light: "light",
  outlined: "outline",
  text: "subtle",
  outline: "outline",
  default: "filled",
  ghost: "subtle",
  destructive: "filled",
} as const
const colors = {
  primary: "satsy",
  "default-gray": "warm",
  error: "red",
  warning: "yellow",
  success: "green",
  info: "mint",
} as const

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      variant = "filled",
      color = "primary",
      size = "sm",
      iconOnly,
      loading,
      leftIcon,
      rightIcon,
      children,
      className,
      ...props
    },
    ref
  ) {
    const shared = {
      ...props,
      ref,
      size: size ?? "sm",
      variant: variants[variant ?? "filled"],
      color: variant === "destructive" ? "red" : colors[color ?? "primary"],
      loading: !!loading,
      className: cn("workspace-button", className),
    }
    return iconOnly ? (
      <ActionIcon
        {...shared}
        size={{ xs: 24, sm: 30, md: 34, lg: 38, xl: 42 }[size ?? "sm"]}
      >
        {leftIcon ?? children}
      </ActionIcon>
    ) : (
      <MantineButton
        {...shared}
        leftSection={leftIcon}
        rightSection={rightIcon}
      >
        {children}
      </MantineButton>
    )
  }
)

export function buttonVariants({
  variant = "filled",
  color = "primary",
  size = "md",
  className,
}: Pick<
  ButtonProps,
  "variant" | "color" | "size" | "className" | "iconOnly"
> = {}) {
  return cn(
    "workspace-link-button",
    `workspace-link-button--${variant}`,
    `workspace-link-button--${color}`,
    `workspace-link-button--${size}`,
    className
  )
}

type InputProps = Omit<React.ComponentPropsWithoutRef<"input">, "size"> & {
  label?: React.ReactNode
  error?: boolean | string
  helperText?: string
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
  leadingAddon?: React.ReactNode
  trailingAddon?: React.ReactNode
  optionalText?: string
  labelIcon?: React.ReactNode
  variant?: "classic" | "line"
}
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  function Input(
    {
      label,
      error,
      helperText,
      leftIcon,
      rightIcon,
      leadingAddon,
      trailingAddon,
      optionalText,
      labelIcon,
      variant,
      className,
      ...props
    },
    ref
  ) {
    return (
      <TextInput
        {...props}
        ref={ref}
        label={
          label ? (
            <>
              {label} {optionalText} {labelIcon}
            </>
          ) : undefined
        }
        error={error ? helperText || true : undefined}
        description={!error ? helperText : undefined}
        leftSection={leftIcon ?? leadingAddon}
        rightSection={rightIcon ?? trailingAddon}
        variant={variant === "line" ? "unstyled" : "default"}
        className={cn("workspace-input", className)}
      />
    )
  }
)
export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentPropsWithoutRef<"textarea">
>(function Textarea({ className, ...props }, ref) {
  return (
    <MantineTextarea
      {...props}
      ref={ref}
      classNames={{ input: className }}
      autosize
      minRows={props.rows ?? 3}
      maxRows={12}
    />
  )
})

export const BadgeColor = {
  DefaultGray: "default-gray",
  Primary: "primary",
  Warning: "warning",
  Success: "success",
  Error: "error",
  Info: "info",
} as const
export const BadgeVariant = {
  Outline: "outline",
  Light: "light",
  Filled: "filled",
} as const
type BadgeProps = Omit<React.ComponentPropsWithoutRef<"span">, "color"> & {
  color?: keyof typeof colors
  variant?: "outline" | "light" | "filled"
  size?: "sm" | "md" | "lg"
  icon?: React.ReactNode
  iconPosition?: "left" | "right"
  dot?: boolean
}
export function Badge({
  color = "default-gray",
  variant = "light",
  size = "md",
  icon,
  iconPosition = "left",
  dot,
  children,
  ...props
}: BadgeProps) {
  return (
    <MantineBadge
      {...props}
      component="span"
      color={colors[color]}
      variant={dot ? "dot" : variant}
      size={size}
      leftSection={iconPosition === "left" ? icon : undefined}
      rightSection={iconPosition === "right" ? icon : undefined}
    >
      {children}
    </MantineBadge>
  )
}

type DivProps = React.ComponentPropsWithoutRef<"div">
export function Card({
  className,
  size: _size,
  ...props
}: DivProps & { size?: string }) {
  return (
    <Paper
      withBorder
      radius="lg"
      data-slot="card"
      className={cn("workspace-card", className)}
      {...props}
    />
  )
}
export function CardHeader({ className, ...props }: DivProps) {
  return (
    <Box
      data-slot="card-header"
      className={cn("workspace-card-header", className)}
      {...props}
    />
  )
}
export function CardContent({ className, ...props }: DivProps) {
  return (
    <Box
      data-slot="card-content"
      className={cn("workspace-card-content", className)}
      {...props}
    />
  )
}
export function CardFooter({ className, ...props }: DivProps) {
  return (
    <Group
      data-slot="card-footer"
      className={cn("workspace-card-footer", className)}
      {...props}
    />
  )
}
export function CardAction({ className, ...props }: DivProps) {
  return (
    <Box
      data-slot="card-action"
      className={cn("workspace-card-action", className)}
      {...props}
    />
  )
}
export function CardTitle({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div">) {
  return (
    <Text
      component="div"
      fw={650}
      data-slot="card-title"
      className={cn("workspace-card-title", className)}
      {...props}
    />
  )
}
export function CardDescription(props: React.ComponentPropsWithoutRef<"div">) {
  return (
    <Text
      component="div"
      size="sm"
      c="dimmed"
      data-slot="card-description"
      {...props}
    />
  )
}

export function Field({
  orientation = "vertical",
  className,
  ...props
}: DivProps & { orientation?: "vertical" | "horizontal" | "responsive" }) {
  return (
    <Box
      role="group"
      data-slot="field"
      data-orientation={orientation}
      className={cn("workspace-field", className)}
      {...props}
    />
  )
}
export function FieldGroup({ className, ...props }: DivProps) {
  return (
    <Stack gap="md" data-slot="field-group" className={className} {...props} />
  )
}
export function FieldLabel(props: React.ComponentPropsWithoutRef<"label">) {
  return <MantineInput.Label {...props} />
}
export const Label = FieldLabel
export function FieldDescription(props: React.ComponentPropsWithoutRef<"p">) {
  return <MantineInput.Description component="p" {...props} />
}
export function FieldError({
  errors,
  children,
  ...props
}: DivProps & { errors?: Array<{ message?: string } | undefined> }) {
  const message =
    children ??
    [...new Set(errors?.map((error) => error?.message).filter(Boolean))].join(
      ". "
    )
  return message ? (
    <MantineInput.Error component="div" role="alert" {...props}>
      {message}
    </MantineInput.Error>
  ) : null
}
export function FieldSet(props: React.ComponentPropsWithoutRef<"fieldset">) {
  return <Fieldset variant="unstyled" {...props} />
}
export function FieldLegend({
  variant: _variant,
  ...props
}: React.ComponentPropsWithoutRef<"legend"> & { variant?: string }) {
  return <Box component="legend" fw={600} mb="xs" {...props} />
}

export function Skeleton({ className, ...props }: DivProps) {
  return <MantineSkeleton className={className} radius="md" {...props} />
}
export function Spinner({ className }: { className?: string }) {
  return <Loader size="sm" className={className} />
}
export function Separator({
  orientation = "horizontal",
  decorative: _decorative,
  ...props
}: DivProps & {
  orientation?: "horizontal" | "vertical"
  decorative?: boolean
}) {
  return <Divider orientation={orientation} {...props} />
}
export function ProgressBar({
  value,
  showPercentage = false,
  label,
  color = "primary",
  orientation: _orientation,
  className,
  ...props
}: Omit<DivProps, "color"> & {
  value: number
  color?: string
  showPercentage?: boolean
  label?: React.ReactNode
  orientation?: string
}) {
  return (
    <Stack gap={6} className={className}>
      {(label || showPercentage) && (
        <Group justify="space-between">
          <Text size="sm">{label}</Text>
          {showPercentage && <Text size="xs">{Math.round(value)}%</Text>}
        </Group>
      )}
      <Progress
        {...props}
        value={value}
        color={colors[color as keyof typeof colors] ?? color}
        size="sm"
        radius="xl"
      />
    </Stack>
  )
}
export const ProgressBarBase = ProgressBar

export function CompoundAlert({
  variant = "default",
  children,
  ...props
}: DivProps & { variant?: "default" | "destructive" | "success" | "warning" }) {
  return (
    <Alert
      color={
        {
          default: "satsy",
          destructive: "red",
          success: "green",
          warning: "yellow",
        }[variant]
      }
      variant="light"
      {...props}
    >
      {children}
    </Alert>
  )
}
export function CompoundAlertTitle(
  props: React.ComponentPropsWithoutRef<"h5">
) {
  return <Text component="h5" fw={600} mb={4} {...props} />
}
export function CompoundAlertDescription(props: DivProps) {
  return <Text component="div" size="sm" {...props} />
}

export function Empty({ className, ...props }: DivProps) {
  return (
    <Stack
      align="center"
      justify="center"
      gap="lg"
      data-slot="empty"
      className={cn("workspace-empty", className)}
      {...props}
    />
  )
}
export function EmptyHeader(props: DivProps) {
  return <Stack align="center" gap="xs" ta="center" maw={420} {...props} />
}
export function EmptyTitle(props: DivProps) {
  return <Title component="div" order={3} size="h4" {...props} />
}
export function EmptyDescription(props: React.ComponentPropsWithoutRef<"p">) {
  return <Text component="p" size="sm" c="dimmed" ta="center" {...props} />
}
export function EmptyContent(props: DivProps) {
  return <Group justify="center" {...props} />
}
export function EmptyMedia({
  variant = "default",
  ...props
}: DivProps & { variant?: "default" | "icon" }) {
  return variant === "icon" ? (
    <ThemeIcon size={48} radius="xl" variant="light" {...props} />
  ) : (
    <Box {...props} />
  )
}

type CheckboxProps = Omit<
  React.ComponentPropsWithoutRef<"input">,
  "size" | "onChange" | "type"
> & {
  onCheckedChange?: (checked: boolean) => void
  onChange?: React.ChangeEventHandler<HTMLInputElement>
  checked?: boolean
  indeterminate?: boolean
  size?: "sm" | "md" | "lg"
}
export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  function Checkbox(
    { onCheckedChange, onChange, color = "primary", ...props },
    ref
  ) {
    return (
      <MantineCheckbox
        {...props}
        color={colors[color as keyof typeof colors] ?? color}
        iconColor={
          color === "primary" ? "var(--primary-foreground)" : undefined
        }
        ref={ref}
        onChange={(event) => {
          onChange?.(event)
          onCheckedChange?.(event.currentTarget.checked)
        }}
      />
    )
  }
)
type RadioGroupProps = Omit<DivProps, "onChange" | "defaultValue" | "color"> & {
  items: {
    value: string
    label?: React.ReactNode
    description?: React.ReactNode
    helperText?: React.ReactNode
    disabled?: boolean
  }[]
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  onChange?: (value: string) => void
  orientation?: "vertical" | "horizontal"
  disabled?: boolean
  name?: string
  color?: string
}
export function RadioGroup({
  items,
  value,
  defaultValue,
  onValueChange,
  onChange,
  orientation = "vertical",
  disabled,
  color = "primary",
  ...props
}: RadioGroupProps) {
  return (
    <Radio.Group
      {...props}
      value={value}
      defaultValue={defaultValue}
      onChange={onChange ?? onValueChange}
    >
      <Group
        gap="md"
        align="start"
        style={{ flexDirection: orientation === "vertical" ? "column" : "row" }}
      >
        {items.map(({ helperText, description, ...item }) => (
          <Radio
            key={item.value}
            {...item}
            description={description ?? helperText}
            color={colors[color as keyof typeof colors] ?? color}
            disabled={disabled || item.disabled}
          />
        ))}
      </Group>
    </Radio.Group>
  )
}

export function InputGroup({ className, ...props }: DivProps) {
  return (
    <Group
      gap={0}
      wrap="nowrap"
      data-slot="input-group"
      className={cn("workspace-input-group", className)}
      {...props}
    />
  )
}
export const InputGroupInput = React.forwardRef<
  HTMLInputElement,
  Omit<React.ComponentPropsWithoutRef<"input">, "size">
>(function InputGroupInput({ className, ...props }, ref) {
  return (
    <TextInput
      {...props}
      ref={ref}
      variant="unstyled"
      data-slot="input-group-control"
      styles={{
        root: { alignSelf: "stretch" },
        wrapper: { height: "100%" },
        input: { minHeight: 0, height: "100%", background: "transparent" },
      }}
      className={cn("min-w-0 flex-1", className)}
    />
  )
})
export function InputGroupAddon({
  align = "inline-start",
  className,
  ...props
}: DivProps & { align?: string }) {
  return (
    <Box
      data-align={align}
      className={cn("workspace-input-addon", className)}
      {...props}
    />
  )
}

export function ButtonGroup({ className, ...props }: DivProps) {
  return <MantineButton.Group className={className} {...props} />
}
export function ButtonGroupButton({
  selected,
  ...props
}: ButtonProps & { selected?: boolean }) {
  return (
    <Button
      {...props}
      variant={selected ? "light" : "text"}
      aria-pressed={selected}
    />
  )
}
