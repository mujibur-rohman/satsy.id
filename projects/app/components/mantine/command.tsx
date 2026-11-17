"use client"

/* Legacy prop names are consumed here while Mantine owns rendering and interaction. */
/* eslint @typescript-eslint/no-unused-vars: ["warn", { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" }] */
import * as React from "react"
import {
  Box,
  Combobox,
  ScrollArea,
  TextInput,
  useCombobox,
} from "@mantine/core"
import { SearchIcon } from "lucide-react"
import { cn } from "@/lib/utils"

const CommandContext = React.createContext(new Map<string, () => void>())
export function Command({
  shouldFilter: _shouldFilter,
  children,
  ...props
}: React.ComponentPropsWithoutRef<"div"> & { shouldFilter?: boolean }) {
  const store = useCombobox({ opened: true })
  const actions = React.useMemo(() => new Map<string, () => void>(), [])
  return (
    <CommandContext.Provider value={actions}>
      <Combobox
        store={store}
        onOptionSubmit={(value) => actions.get(value)?.()}
      >
        <Box {...props}>{children}</Box>
      </Combobox>
    </CommandContext.Provider>
  )
}
export function CommandInput({
  onValueChange,
  ...props
}: Omit<React.ComponentPropsWithoutRef<"input">, "size"> & {
  onValueChange?: (value: string) => void
}) {
  return (
    <Combobox.EventsTarget>
      <TextInput
        {...props}
        leftSection={<SearchIcon size={18} />}
        onChange={(event) => onValueChange?.(event.currentTarget.value)}
      />
    </Combobox.EventsTarget>
  )
}
export function CommandList(props: React.ComponentPropsWithoutRef<"div">) {
  return (
    <ScrollArea.Autosize mah={360}>
      <Combobox.Options p="xs" {...props} />
    </ScrollArea.Autosize>
  )
}
export function CommandGroup({
  heading,
  children,
}: {
  heading?: string
  children: React.ReactNode
}) {
  return <Combobox.Group label={heading}>{children}</Combobox.Group>
}
export function CommandItem({
  value,
  onSelect,
  className,
  ...props
}: Omit<React.ComponentPropsWithoutRef<"div">, "onSelect"> & {
  value: string
  onSelect?: () => void
}) {
  const actions = React.useContext(CommandContext)
  React.useEffect(() => {
    if (onSelect) actions.set(value, onSelect)
    return () => {
      actions.delete(value)
    }
  }, [actions, value, onSelect])
  return (
    <Combobox.Option
      {...props}
      value={value}
      className={cn("workspace-command-item", className)}
    />
  )
}
