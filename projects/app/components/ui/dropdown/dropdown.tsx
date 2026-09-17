"use client";

import React from "react";

import { cn } from "@/lib/utils";
import { Button, ButtonColor, ButtonSize, ButtonVariant } from "../button";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const DropdownPosition = {
  BottomLeft: "bottom-left",
  BottomRight: "bottom-right",
  TopLeft: "top-left",
  TopRight: "top-right",
} as const;
export type DropdownPosition = (typeof DropdownPosition)[keyof typeof DropdownPosition];

// ─── Data model ───────────────────────────────────────────────────────────────

export interface DropdownMenuItem {
  id: string;
  label: React.ReactNode;
  /** Rendered at 20px, left of the label — matches the Figma "bookmark-empty" slot */
  icon?: React.ReactNode;
  disabled?: boolean;
  onSelect?: () => void;
}

export interface DropdownMenuGroup {
  /** Renders a caption "Heading" row above the group's items; groups without one render bare */
  heading?: string;
  items: DropdownMenuItem[];
}

// ─── Chevron ──────────────────────────────────────────────────────────────────
// Traced from Figma's "nav-arrow-down" vector — same "single glyph + CSS rotation"
// convention as CheckboxTree's local ChevronIcon (points down by default, flips to
// point up via `rotate-180` when the menu is open, mirroring the Figma
// nav-arrow-down/nav-arrow-up pair without shipping two separate icon assets).

function ChevronDownIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M4 6L8 10L12 6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface DropdownProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Grouped menu items — a group without `heading` renders as a bare list */
  groups: DropdownMenuGroup[];
  /** Trigger button text — ignored when `trigger` is passed */
  label?: React.ReactNode;
  /**
   * Custom trigger content, swapped in for the default label+chevron `Button`.
   * Deliberate deviation from Figma (which only specs the labeled/chevron
   * trigger): real call-sites need icon-only triggers (e.g. a kebab "..."
   * button), so any content can be passed here and is wrapped with the same
   * open/close + aria wiring as the default trigger.
   */
  trigger?: React.ReactNode;
  position?: DropdownPosition;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  /** Merged onto the root wrapper (positions the trigger + menu) */
  className?: string;
  /** Merged onto the menu panel */
  menuClassName?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const Dropdown = React.forwardRef<HTMLDivElement, DropdownProps>(
  (
    {
      groups,
      label = "Select",
      trigger,
      position = DropdownPosition.BottomRight,
      open,
      defaultOpen = false,
      onOpenChange,
      disabled = false,
      className,
      menuClassName,
      ...props
    },
    ref,
  ) => {
    const rootRef = React.useRef<HTMLDivElement>(null);
    React.useImperativeHandle(ref, () => rootRef.current as HTMLDivElement);

    const isControlled = open !== undefined;
    const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
    const isOpen = isControlled ? !!open : uncontrolledOpen;

    const setOpen = React.useCallback(
      (next: boolean) => {
        if (!isControlled) setUncontrolledOpen(next);
        onOpenChange?.(next);
      },
      [isControlled, onOpenChange],
    );

    // Click-outside + Escape close — the menu is a plain absolutely-positioned
    // panel (no portal), so this is the minimum needed to behave like a real
    // dropdown instead of a static, always-dismissible-by-toggle-only panel.
    React.useEffect(() => {
      if (!isOpen) return;

      const handlePointerDown = (event: PointerEvent) => {
        if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
      };
      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") setOpen(false);
      };

      document.addEventListener("pointerdown", handlePointerDown);
      document.addEventListener("keydown", handleKeyDown);
      return () => {
        document.removeEventListener("pointerdown", handlePointerDown);
        document.removeEventListener("keydown", handleKeyDown);
      };
    }, [isOpen, setOpen]);

    const handleSelect = (item: DropdownMenuItem) => {
      if (item.disabled) return;
      item.onSelect?.();
      setOpen(false);
    };

    const isTop =
      position === DropdownPosition.TopLeft ||
      position === DropdownPosition.TopRight;
    const isRight =
      position === DropdownPosition.BottomRight ||
      position === DropdownPosition.TopRight;

    return (
      <div
        ref={rootRef}
        {...props}
        className={cn("relative inline-block font-arimo", className)}
      >
        {trigger ? (
          React.isValidElement(trigger) ? (
            // Clone rather than wrap: `trigger` is typically itself an
            // interactive element (a Button) — wrapping it in another
            // <button> would nest two interactive elements, which is invalid
            // HTML and breaks hydration.
            React.cloneElement(
              trigger as React.ReactElement<Record<string, unknown>>,
              {
              "aria-haspopup": "menu",
              "aria-expanded": isOpen,
              disabled,
              onClick: (event: React.MouseEvent<HTMLElement>) => {
                (
                  trigger.props as { onClick?: React.MouseEventHandler }
                )?.onClick?.(event);
                setOpen(!isOpen);
              },
            })
          ) : (
            <span
              role="button"
              tabIndex={0}
              aria-haspopup="menu"
              aria-expanded={isOpen}
              aria-disabled={disabled}
              onClick={() => !disabled && setOpen(!isOpen)}
              onKeyDown={(event) => {
                if (disabled) return;
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setOpen(!isOpen);
                }
              }}
            >
              {trigger}
            </span>
          )
        ) : (
          <Button
            type="button"
            variant={ButtonVariant.Filled}
            color={ButtonColor.DefaultGray}
            size={ButtonSize.LG}
            aria-haspopup="menu"
            aria-expanded={isOpen}
            disabled={disabled}
            onClick={() => setOpen(!isOpen)}
            rightIcon={
              <ChevronDownIcon
                className={cn(
                  "size-5 transition-transform duration-150",
                  isOpen && "rotate-180",
                )}
              />
            }
          >
            {label}
          </Button>
        )}

        {isOpen && (
          <div
            role="menu"
            className={cn(
              "absolute z-10 w-[246px] overflow-hidden rounded-lg border border-border-200 bg-bg-0 py-2 shadow-l",
              isTop ? "bottom-full mb-[13px]" : "top-full mt-[13px]",
              isRight ? "right-0" : "left-0",
              menuClassName,
            )}
          >
            {groups.map((group, groupIndex) => (
              <React.Fragment key={group.heading ?? groupIndex}>
                {group.heading && (
                  <div className="w-full border-b border-border-100 px-2.5 py-2">
                    <span className="text-caption text-text-tertiary">
                      {group.heading}
                    </span>
                  </div>
                )}
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    onClick={() => handleSelect(item)}
                    className={cn(
                      "flex w-full items-center gap-1.5 px-4 py-2 text-left text-paragraph-s text-text-secondary",
                      "hover:bg-bg-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent",
                    )}
                  >
                    {item.icon && (
                      <span className="shrink-0 [&>svg]:size-5">
                        {item.icon}
                      </span>
                    )}
                    <span className="min-w-0 flex-1 truncate">
                      {item.label}
                    </span>
                  </button>
                ))}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    );
  },
);

Dropdown.displayName = "Dropdown";

export default Dropdown;
