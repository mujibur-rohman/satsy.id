"use client";

/**
 * CompoundDropdownMenu — compound-API DropdownMenu using @radix-ui/react-dropdown-menu.
 *
 * Use when you need arbitrary menu content — nested sub-menus, separators, labels,
 * checkbox/radio items, or custom item renders — that the flat `Dropdown` (groups[]
 * array prop) cannot support.
 *
 * Styled with @merdeka/ui design tokens:
 *   - Content: `bg-bg-0`, `border-border-200`, `shadow-l`, `rounded-lg`, `py-2`
 *   - Item: `text-paragraph-s`, `text-text-secondary`, hover `bg-bg-0-hover`, active `bg-bg-100`
 *   - Label: `text-caption`, `text-text-tertiary`, `border-b border-border-100`
 *   - Separator: `bg-border-100`
 *
 * API (compound — full control):
 *   <CompoundDropdownMenu>
 *     <CompoundDropdownMenuTrigger asChild>
 *       <Button>Open</Button>
 *     </CompoundDropdownMenuTrigger>
 *     <CompoundDropdownMenuContent>
 *       <CompoundDropdownMenuLabel>Section</CompoundDropdownMenuLabel>
 *       <CompoundDropdownMenuItem onSelect={() => {}}>Action</CompoundDropdownMenuItem>
 *       <CompoundDropdownMenuSeparator />
 *       <CompoundDropdownMenuItem disabled>Disabled</CompoundDropdownMenuItem>
 *     </CompoundDropdownMenuContent>
 *   </CompoundDropdownMenu>
 */

import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import React from "react";

import { cn } from "@/lib/utils";

// ─── Chevron icon for sub-trigger ─────────────────────────────────────────────
function ChevronRightIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M6 4L10 8L6 12"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M3 8L6.5 11.5L13 4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────
const CompoundDropdownMenu = DropdownMenuPrimitive.Root;
CompoundDropdownMenu.displayName = "CompoundDropdownMenu";

// ─── Trigger ──────────────────────────────────────────────────────────────────
const CompoundDropdownMenuTrigger = DropdownMenuPrimitive.Trigger;
CompoundDropdownMenuTrigger.displayName = "CompoundDropdownMenuTrigger";

// ─── Group ────────────────────────────────────────────────────────────────────
const CompoundDropdownMenuGroup = DropdownMenuPrimitive.Group;
CompoundDropdownMenuGroup.displayName = "CompoundDropdownMenuGroup";

// ─── Portal ───────────────────────────────────────────────────────────────────
const CompoundDropdownMenuPortal = DropdownMenuPrimitive.Portal;
CompoundDropdownMenuPortal.displayName = "CompoundDropdownMenuPortal";

// ─── Sub ──────────────────────────────────────────────────────────────────────
const CompoundDropdownMenuSub = DropdownMenuPrimitive.Sub;
CompoundDropdownMenuSub.displayName = "CompoundDropdownMenuSub";

// ─── RadioGroup ───────────────────────────────────────────────────────────────
const CompoundDropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup;
CompoundDropdownMenuRadioGroup.displayName = "CompoundDropdownMenuRadioGroup";

// ─── SubTrigger ───────────────────────────────────────────────────────────────
const CompoundDropdownMenuSubTrigger = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.SubTrigger>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.SubTrigger> & {
    inset?: boolean;
  }
>(({ className, inset, children, ...props }, ref) => (
  <DropdownMenuPrimitive.SubTrigger
    ref={ref}
    className={cn(
      "flex cursor-default select-none items-center gap-1.5 px-4 py-2",
      "text-paragraph-s text-text-secondary outline-none transition-colors",
      "data-[highlighted]:bg-bg-0-hover data-[state=open]:bg-bg-0-hover",
      "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      inset && "pl-8",
      className,
    )}
    {...props}
  >
    {children}
    <ChevronRightIcon className="ml-auto h-4 w-4" />
  </DropdownMenuPrimitive.SubTrigger>
));
CompoundDropdownMenuSubTrigger.displayName =
  DropdownMenuPrimitive.SubTrigger.displayName;

// ─── SubContent ───────────────────────────────────────────────────────────────
const CompoundDropdownMenuSubContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.SubContent>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.SubContent>
>(({ className, ...props }, ref) => (
  <DropdownMenuPrimitive.SubContent
    ref={ref}
    className={cn(
      "z-[99999] min-w-[8rem] overflow-hidden",
      "rounded-lg border border-border-200 bg-bg-0 py-2",
      "text-text-secondary shadow-l",
      "data-[state=open]:animate-in data-[state=closed]:animate-out",
      "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      "data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
      "data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2",
      "data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
      className,
    )}
    {...props}
  />
));
CompoundDropdownMenuSubContent.displayName =
  DropdownMenuPrimitive.SubContent.displayName;

// ─── Content ──────────────────────────────────────────────────────────────────
const CompoundDropdownMenuContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>
>(({ className, sideOffset = 4, ...props }, ref) => (
  <DropdownMenuPrimitive.Portal>
    <DropdownMenuPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        "z-[99999] min-w-[8rem] overflow-hidden",
        "rounded-lg border border-border-200 bg-bg-0 py-2",
        "text-text-secondary shadow-l",
        "data-[state=open]:animate-in data-[state=closed]:animate-out",
        "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
        "data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
        "data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2",
        "data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
        className,
      )}
      {...props}
    />
  </DropdownMenuPrimitive.Portal>
));
CompoundDropdownMenuContent.displayName =
  DropdownMenuPrimitive.Content.displayName;

// ─── Item ─────────────────────────────────────────────────────────────────────
const CompoundDropdownMenuItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> & {
    inset?: boolean;
  }
>(({ className, inset, ...props }, ref) => (
  <DropdownMenuPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex cursor-default select-none items-center gap-1.5",
      "px-4 py-2 text-paragraph-s text-text-secondary outline-none transition-colors",
      "data-[highlighted]:bg-bg-0-hover active:bg-bg-100",
      "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      inset && "pl-8",
      className,
    )}
    {...props}
  />
));
CompoundDropdownMenuItem.displayName = DropdownMenuPrimitive.Item.displayName;

// ─── CheckboxItem ─────────────────────────────────────────────────────────────
const CompoundDropdownMenuCheckboxItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.CheckboxItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.CheckboxItem>
>(({ className, children, checked, ...props }, ref) => (
  <DropdownMenuPrimitive.CheckboxItem
    ref={ref}
    className={cn(
      "relative flex cursor-default select-none items-center gap-1.5",
      "py-2 pl-8 pr-4 text-paragraph-s text-text-secondary outline-none transition-colors",
      "data-[highlighted]:bg-bg-0-hover active:bg-bg-100",
      "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      className,
    )}
    checked={checked}
    {...props}
  >
    <span className="absolute left-3 flex h-4 w-4 items-center justify-center">
      <DropdownMenuPrimitive.ItemIndicator>
        <CheckIcon className="h-4 w-4" />
      </DropdownMenuPrimitive.ItemIndicator>
    </span>
    {children}
  </DropdownMenuPrimitive.CheckboxItem>
));
CompoundDropdownMenuCheckboxItem.displayName =
  DropdownMenuPrimitive.CheckboxItem.displayName;

// ─── RadioItem ────────────────────────────────────────────────────────────────
const CompoundDropdownMenuRadioItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.RadioItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.RadioItem>
>(({ className, children, ...props }, ref) => (
  <DropdownMenuPrimitive.RadioItem
    ref={ref}
    className={cn(
      "relative flex cursor-default select-none items-center gap-1.5",
      "py-2 pl-8 pr-4 text-paragraph-s text-text-secondary outline-none transition-colors",
      "data-[highlighted]:bg-bg-0-hover active:bg-bg-100",
      "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      className,
    )}
    {...props}
  >
    <span className="absolute left-3 flex h-4 w-4 items-center justify-center">
      <DropdownMenuPrimitive.ItemIndicator>
        <span className="h-2 w-2 rounded-full bg-current" />
      </DropdownMenuPrimitive.ItemIndicator>
    </span>
    {children}
  </DropdownMenuPrimitive.RadioItem>
));
CompoundDropdownMenuRadioItem.displayName =
  DropdownMenuPrimitive.RadioItem.displayName;

// ─── Label ────────────────────────────────────────────────────────────────────
const CompoundDropdownMenuLabel = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Label> & {
    inset?: boolean;
  }
>(({ className, inset, ...props }, ref) => (
  <DropdownMenuPrimitive.Label
    ref={ref}
    className={cn(
      "border-b border-border-100 px-2.5 py-2 text-caption text-text-tertiary",
      inset && "pl-8",
      className,
    )}
    {...props}
  />
));
CompoundDropdownMenuLabel.displayName = DropdownMenuPrimitive.Label.displayName;

// ─── Separator ────────────────────────────────────────────────────────────────
const CompoundDropdownMenuSeparator = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <DropdownMenuPrimitive.Separator
    ref={ref}
    className={cn("my-2 h-px bg-border-100", className)}
    {...props}
  />
));
CompoundDropdownMenuSeparator.displayName =
  DropdownMenuPrimitive.Separator.displayName;

// ─── Shortcut ─────────────────────────────────────────────────────────────────
const CompoundDropdownMenuShortcut = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) => (
  <span
    className={cn("ml-auto text-caption tracking-widest opacity-60", className)}
    {...props}
  />
);
CompoundDropdownMenuShortcut.displayName = "CompoundDropdownMenuShortcut";

// ─── Exports ──────────────────────────────────────────────────────────────────
export {
  CompoundDropdownMenu,
  CompoundDropdownMenuCheckboxItem,
  CompoundDropdownMenuContent,
  CompoundDropdownMenuGroup,
  CompoundDropdownMenuItem,
  CompoundDropdownMenuLabel,
  CompoundDropdownMenuPortal,
  CompoundDropdownMenuRadioGroup,
  CompoundDropdownMenuRadioItem,
  CompoundDropdownMenuSeparator,
  CompoundDropdownMenuShortcut,
  CompoundDropdownMenuSub,
  CompoundDropdownMenuSubContent,
  CompoundDropdownMenuSubTrigger,
  CompoundDropdownMenuTrigger,
};
