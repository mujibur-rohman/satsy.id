"use client"

/* Legacy prop names are consumed here while Mantine owns rendering and interaction. */
/* eslint @typescript-eslint/no-unused-vars: ["warn", { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" }] */

import * as React from "react"
import {
  Box,
  Chip,
  Collapse,
  Group,
  Menu,
  Modal,
  Tabs,
  Text,
  SegmentedControl,
  type TabsProps,
} from "@mantine/core"
import { Button } from "./primitives"
import { cn } from "@/lib/utils"

type DivProps = React.ComponentPropsWithoutRef<"div">
const DialogContext = React.createContext({ close: () => {}, alert: false })
type DialogProps = {
  children: React.ReactNode
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (opened: boolean) => void
  alert?: boolean
}
export function Dialog({
  children,
  open,
  defaultOpen = false,
  onOpenChange,
  alert = false,
}: DialogProps) {
  const [localOpen, setLocalOpen] = React.useState(defaultOpen)
  const close = () => {
    setLocalOpen(false)
    onOpenChange?.(false)
  }
  return (
    <DialogContext.Provider value={{ close, alert }}>
      <Modal.Root
        opened={open ?? localOpen}
        onClose={close}
        centered
        closeOnClickOutside={!alert}
        closeOnEscape={!alert}
        size="lg"
        transitionProps={{ duration: 160 }}
        returnFocus
      >
        {children}
      </Modal.Root>
    </DialogContext.Provider>
  )
}
export function DialogContent({
  className,
  children,
  showCloseButton = true,
  mobileLayout,
  ...props
}: DivProps & { showCloseButton?: boolean; mobileLayout?: string }) {
  const { alert } = React.useContext(DialogContext)
  return (
    <>
      <Modal.Overlay backgroundOpacity={0.24} blur={3} />
      <Modal.Content
        {...props}
        role={alert ? "alertdialog" : "dialog"}
        data-slot="dialog-content"
        data-workspace-modal={mobileLayout}
        classNames={{ content: cn("workspace-dialog", className) }}
      >
        {showCloseButton && !alert && (
          <Modal.CloseButton
            className="workspace-dialog-close"
            aria-label="Tutup / Close"
          />
        )}
        <Modal.Body className="workspace-dialog-body">{children}</Modal.Body>
      </Modal.Content>
    </>
  )
}
export function DialogHeader({ className, ...props }: DivProps) {
  return (
    <Box
      data-slot="dialog-header"
      className={cn("workspace-dialog-header", className)}
      {...props}
    />
  )
}
export function DialogTitle(props: React.ComponentPropsWithoutRef<"h2">) {
  return <Modal.Title {...props} />
}
export function DialogDescription(props: React.ComponentPropsWithoutRef<"p">) {
  return <Text component="p" c="dimmed" size="sm" {...props} />
}
export function DialogFooter({ className, ...props }: DivProps) {
  return (
    <Group
      justify="flex-end"
      gap="sm"
      className={cn("workspace-dialog-footer", className)}
      {...props}
    />
  )
}
export function DialogClose({
  render,
  asChild,
  children,
  onClick,
  ...props
}: React.ComponentPropsWithoutRef<typeof Button> & {
  render?: React.ReactElement
  asChild?: boolean
}) {
  const { close } = React.useContext(DialogContext)
  const click: React.MouseEventHandler<HTMLButtonElement> = (event) => {
    onClick?.(event)
    if (!event.defaultPrevented) close()
  }
  if (render || (asChild && React.isValidElement(children)))
    return React.cloneElement(
      (render ?? children) as React.ReactElement<
        React.ComponentProps<typeof Button>
      >,
      { ...props, onClick: click },
      render ? children : undefined
    )
  return (
    <Button {...props} onClick={click}>
      {children}
    </Button>
  )
}
export function AlertDialog(props: Omit<DialogProps, "alert">) {
  return <Dialog {...props} alert />
}
export const AlertDialogContent = DialogContent
export const AlertDialogHeader = DialogHeader
export const AlertDialogTitle = DialogTitle
export const AlertDialogDescription = DialogDescription
export const AlertDialogFooter = DialogFooter
export function AlertDialogCancel(props: React.ComponentProps<typeof Button>) {
  return <DialogClose variant="outlined" color="default-gray" {...props} />
}
export const AlertDialogAction = DialogClose

export function DropdownMenu({
  open,
  onOpenChange,
  children,
}: {
  open?: boolean
  onOpenChange?: (opened: boolean) => void
  children: React.ReactNode
}) {
  return (
    <Menu
      opened={open}
      onChange={onOpenChange}
      position="bottom-end"
      width="target"
      withinPortal
      shadow="md"
      radius="md"
    >
      {children}
    </Menu>
  )
}
type TriggerProps = {
  children?: React.ReactNode
  render?: React.ReactElement
  asChild?: boolean
}
export function DropdownMenuTrigger({
  render,
  children,
  asChild,
}: TriggerProps) {
  const child = render ? (
    React.cloneElement(
      render as React.ReactElement<{ children?: React.ReactNode }>,
      {},
      children ?? (render.props as { children?: React.ReactNode }).children
    )
  ) : asChild ? (
    children
  ) : (
    <Button variant="text">{children}</Button>
  )
  return <Menu.Target>{child}</Menu.Target>
}
export function DropdownMenuContent({
  align: _align,
  side: _side,
  sideOffset: _offset,
  className,
  ...props
}: DivProps & { align?: string; side?: string; sideOffset?: number }) {
  return (
    <Menu.Dropdown
      miw={200}
      className={cn("workspace-menu", className)}
      {...props}
    />
  )
}
export function DropdownMenuItem({
  variant,
  onSelect,
  render,
  children,
  ...props
}: React.ComponentPropsWithoutRef<"button"> & {
  variant?: "default" | "destructive"
  onSelect?: (event: React.MouseEvent<HTMLButtonElement>) => void
  render?: React.ReactElement
}) {
  const content = (
    <Menu.Item
      {...props}
      color={variant === "destructive" ? "red" : undefined}
      onClick={(event) => {
        props.onClick?.(event)
        onSelect?.(event)
      }}
    >
      {children}
    </Menu.Item>
  )
  return render ? (
    <Menu.Item
      component={Box}
      renderRoot={(rootProps) =>
        React.cloneElement(
          render as React.ReactElement<Record<string, unknown>>,
          rootProps
        )
      }
    >
      {children}
    </Menu.Item>
  ) : (
    content
  )
}
export function DropdownMenuGroup(props: DivProps) {
  return <Box {...props} />
}
export function DropdownMenuLabel(props: DivProps) {
  return <Menu.Label {...props} />
}
export function DropdownMenuSeparator() {
  return <Menu.Divider />
}

export function CompoundTabs({
  onValueChange,
  orientation = "horizontal",
  type,
  color: _color,
  size: _size,
  ...props
}: Omit<TabsProps, "onChange" | "orientation" | "variant" | "color"> & {
  onValueChange?: (value: string) => void
  orientation?: "horizontal" | "vertical"
  type?: string
  color?: string
  size?: string
}) {
  return (
    <Tabs
      {...props}
      onChange={(value) => value && onValueChange?.(value)}
      orientation={orientation}
      variant={type === "pill" ? "pills" : "default"}
      keepMounted={false}
    />
  )
}
export function CompoundTabsList(
  props: React.ComponentPropsWithoutRef<typeof Tabs.List>
) {
  return <Tabs.List {...props} />
}
export function CompoundTabsTrigger(
  props: React.ComponentPropsWithoutRef<typeof Tabs.Tab>
) {
  return <Tabs.Tab {...props} />
}
export function CompoundTabsContent(
  props: React.ComponentPropsWithoutRef<typeof Tabs.Panel>
) {
  return <Tabs.Panel pt="md" {...props} />
}

type ToggleItemProps = {
  value: string
  children: React.ReactNode
  disabled?: boolean
  className?: string
  "aria-label"?: string
}
export function ToggleGroupItem({ children }: ToggleItemProps) {
  return <>{children}</>
}
export function ToggleGroup({
  value,
  defaultValue,
  onValueChange,
  children,
  className,
  variant: _variant,
  size = "sm",
  multiple,
  disabled,
  spacing: _spacing,
  ...props
}: Omit<DivProps, "defaultValue" | "onChange"> & {
  value?: string[]
  defaultValue?: string[]
  onValueChange?: (value: string[]) => void
  variant?: string
  size?: "xs" | "sm" | "md" | "lg"
  multiple?: boolean
  disabled?: boolean
  spacing?: number
}) {
  const data = React.Children.toArray(children)
    .filter(React.isValidElement)
    .map((child) => {
      const p = (child as React.ReactElement<ToggleItemProps>).props
      return {
        value: p.value,
        label: (
          <span className="workspace-segmented-option">
            {p["aria-label"] ? (
              <span className="sr-only">{p["aria-label"]}</span>
            ) : null}
            <span
              className="workspace-segmented-content"
              aria-hidden={p["aria-label"] ? true : undefined}
            >
              {p.children}
            </span>
          </span>
        ),
        disabled: disabled || p.disabled,
      }
    })
  if (multiple)
    return (
      <Chip.Group
        multiple
        value={value}
        defaultValue={defaultValue}
        onChange={onValueChange}
      >
        <Group {...props} className={className} gap="xs">
          {data.map((item) => (
            <Chip
              key={item.value}
              value={item.value}
              disabled={item.disabled}
              size={size}
              variant="light"
            >
              {item.label}
            </Chip>
          ))}
        </Group>
      </Chip.Group>
    )
  return (
    <SegmentedControl
      {...props}
      disabled={disabled}
      size={size}
      withItemsBorders={false}
      value={value?.[0]}
      defaultValue={defaultValue?.[0]}
      onChange={(next) => onValueChange?.([next])}
      data={data}
      className={cn("workspace-segmented", className)}
    />
  )
}

const CollapseContext = React.createContext({ open: false, toggle: () => {} })
export function Collapsible({
  children,
  open,
  defaultOpen = false,
  onOpenChange,
  ...props
}: DivProps & {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [localOpen, setOpen] = React.useState(defaultOpen)
  const opened = open ?? localOpen
  return (
    <CollapseContext.Provider
      value={{
        open: opened,
        toggle: () => {
          setOpen(!opened)
          onOpenChange?.(!opened)
        },
      }}
    >
      <Box {...props}>{children}</Box>
    </CollapseContext.Provider>
  )
}
export function CollapsibleTrigger({
  children,
  render,
  ...props
}: React.ComponentPropsWithoutRef<typeof Button> & {
  render?: React.ReactElement
}) {
  const { open, toggle } = React.useContext(CollapseContext)
  return render ? (
    React.cloneElement(
      render as React.ReactElement<React.ComponentProps<typeof Button>>,
      { ...props, onClick: toggle, "aria-expanded": open },
      children
    )
  ) : (
    <Button {...props} onClick={toggle} aria-expanded={open}>
      {children}
    </Button>
  )
}
export function CollapsibleContent({
  onTransitionEnd: _onTransitionEnd,
  onTransitionStart: _onTransitionStart,
  ...props
}: DivProps) {
  const { open } = React.useContext(CollapseContext)
  return <Collapse expanded={open} {...props} />
}
