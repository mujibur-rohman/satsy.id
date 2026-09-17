"use client";

import React from "react";

import { cn } from "@/lib/utils";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const StatusIndicatorType = {
  Caution: "caution",
  Success: "success",
  Undefined: "undefined",
  InProgress: "in-progress",
  Error: "error",
  Help: "help",
} as const;
export type StatusIndicatorType = (typeof StatusIndicatorType)[keyof typeof StatusIndicatorType];

/**
 * Figma calls this axis "Style". Kept as its own enum (not reused from
 * `BadgeVariant`) since this component has a fourth value — `Blank`, a bare
 * icon+label with no background/border at all — that neither `Badge`'s nor
 * `Alert`'s three-value style axis has.
 */
export const StatusIndicatorVariant = {
  Blank: "blank",
  Light: "light",
  Outline: "outline",
  Filled: "filled",
} as const;
export type StatusIndicatorVariant = (typeof StatusIndicatorVariant)[keyof typeof StatusIndicatorVariant];

/**
 * Figma calls this axis "Icon Type". `Filled`/`Linear` pick between the solid
 * and stroke version of the type's icon glyph; `Dot` swaps the icon for a
 * plain color dot — same concept as `Badge`'s `dot` prop, modeled here as a
 * third icon-type option instead of a boolean since a `StatusIndicator`
 * always shows *something* in its leading slot.
 */
export const StatusIndicatorIconType = {
  Filled: "filled",
  Linear: "linear",
  Dot: "dot",
} as const;
export type StatusIndicatorIconType = (typeof StatusIndicatorIconType)[keyof typeof StatusIndicatorIconType];

// ─── Local icons ──────────────────────────────────────────────────────────────
// Each traced from the real downloaded vector for its type (not
// hand-approximated — same discovery pattern as Alert's/Avatar's icons).
// `Filled` and `Linear` icon types are genuinely different exported vectors
// per type (solid glyph vs. stroke glyph), not one path stroked two ways —
// confirmed by downloading both and diffing. Reproduced via `currentColor` so
// the same path serves every `variant` (light-on-color for `Filled` style,
// colored-on-white elsewhere) instead of needing a separately-baked asset per
// `type`×`variant` cell like Figma's own export.

function WarningTriangleIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 13.3946 11.9918"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M1.33532 11.9918H12.0592C13.0846 11.9918 13.7262 10.8827 13.2151 9.99386L7.85315 0.668704C7.34048 -0.222903 6.05408 -0.222901 5.5414 0.668706L0.17944 9.99386C-0.33167 10.8827 0.309961 11.9918 1.33532 11.9918ZM7.19727 3.99186C7.19727 3.71572 6.97341 3.49186 6.69727 3.49186C6.42112 3.49186 6.19727 3.71572 6.19727 3.99186V6.65853C6.19727 6.93467 6.42112 7.15853 6.69727 7.15853C6.97341 7.15853 7.19727 6.93467 7.19727 6.65853V3.99186ZM7.07559 9.65892C7.26031 9.45366 7.24366 9.13751 7.0384 8.95279C6.83314 8.76807 6.51699 8.78473 6.33227 8.98999L6.3256 8.9974C6.14088 9.20266 6.15754 9.5188 6.3628 9.70352C6.56806 9.88824 6.88421 9.87159 7.06893 9.66633L7.07559 9.65892Z"
        fill="currentColor"
      />
    </svg>
  );
}

function WarningTriangleLinearIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 14.8968 13.4918"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M7.44839 4.74182V7.40849M7.44839 10.0818L7.45506 10.0744M2.08643 12.7418H12.8104C13.8357 12.7418 14.4773 11.6327 13.9662 10.7439L8.60427 1.4187C8.09159 0.527097 6.80519 0.527099 6.29252 1.41871L0.930555 10.7439C0.419445 11.6327 1.06108 12.7418 2.08643 12.7418Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MinusCircleIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 13.3333 13.3333"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M13.3333 6.66667C13.3333 10.3486 10.3486 13.3333 6.66667 13.3333C2.98477 13.3333 0 10.3486 0 6.66667C0 2.98477 2.98477 0 6.66667 0C10.3486 0 13.3333 2.98477 13.3333 6.66667ZM4 6.16667C3.72386 6.16667 3.5 6.39052 3.5 6.66667C3.5 6.94281 3.72386 7.16667 4 7.16667H9.33333C9.60947 7.16667 9.83333 6.94281 9.83333 6.66667C9.83333 6.39052 9.60947 6.16667 9.33333 6.16667H4Z"
        fill="currentColor"
      />
    </svg>
  );
}

function MinusCircleLinearIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 14.8333 14.8333"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M4.75 7.41667H10.0833M14.0833 7.41667C14.0833 11.0986 11.0986 14.0833 7.41667 14.0833C3.73477 14.0833 0.75 11.0986 0.75 7.41667C0.75 3.73477 3.73477 0.75 7.41667 0.75C11.0986 0.75 14.0833 3.73477 14.0833 7.41667Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckCircleIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 13.3333 13.3333"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M13.3333 6.66667C13.3333 10.3486 10.3486 13.3333 6.66667 13.3333C2.98477 13.3333 0 10.3486 0 6.66667C0 2.98477 2.98477 0 6.66667 0C10.3486 0 13.3333 2.98477 13.3333 6.66667ZM10.3738 4.70711C10.569 4.51184 10.569 4.19526 10.3738 4C10.1785 3.80474 9.86193 3.80474 9.66667 4L5.35355 8.31311L3.70711 6.66667C3.51184 6.4714 3.19526 6.4714 3 6.66667C2.80474 6.86193 2.80474 7.17851 3 7.37377L5 9.37377C5.19526 9.56904 5.51184 9.56904 5.70711 9.37377L10.3738 4.70711Z"
        fill="currentColor"
      />
    </svg>
  );
}

function CheckCircleLinearIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 14.8333 14.8333"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M4.08333 7.75L6.08333 9.75L10.75 5.08333M14.0833 7.41667C14.0833 11.0986 11.0986 14.0833 7.41667 14.0833C3.73477 14.0833 0.75 11.0986 0.75 7.41667C0.75 3.73477 3.73477 0.75 7.41667 0.75C11.0986 0.75 14.0833 3.73477 14.0833 7.41667Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ClockIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 13.3333 13.3333"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M13.3333 6.66667C13.3333 10.3486 10.3486 13.3333 6.66667 13.3333C2.98477 13.3333 0 10.3486 0 6.66667C0 2.98477 2.98477 0 6.66667 0C10.3486 0 13.3333 2.98477 13.3333 6.66667ZM7.16667 2.66667C7.16667 2.39052 6.94281 2.16667 6.66667 2.16667C6.39052 2.16667 6.16667 2.39052 6.16667 2.66667L6.16667 6.66667C6.16667 6.94281 6.39052 7.16667 6.66667 7.16667H10.6667C10.9428 7.16667 11.1667 6.94281 11.1667 6.66667C11.1667 6.39052 10.9428 6.16667 10.6667 6.16667H7.16667L7.16667 2.66667Z"
        fill="currentColor"
      />
    </svg>
  );
}

function ClockLinearIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 14.8333 14.8333"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M7.41667 3.41667L7.41667 7.41667L11.4167 7.41667M14.0833 7.41667C14.0833 11.0986 11.0986 14.0833 7.41667 14.0833C3.73477 14.0833 0.75 11.0986 0.75 7.41667C0.75 3.73477 3.73477 0.75 7.41667 0.75C11.0986 0.75 14.0833 3.73477 14.0833 7.41667Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** `Error`'s `Filled` icon type — a filled circle with an X cutout, not a stroke outline. */
function DeleteCircleIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 13.3333 13.3333"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M13.3333 6.66667C13.3333 10.3486 10.3486 13.3333 6.66667 13.3333C2.98477 13.3333 0 10.3486 0 6.66667C0 2.98477 2.98477 0 6.66667 0C10.3486 0 13.3333 2.98477 13.3333 6.66667ZM4.5621 3.85499C4.36684 3.65973 4.05025 3.65973 3.85499 3.85499C3.65973 4.05025 3.65973 4.36683 3.85499 4.5621L6.05372 6.76083L3.85499 8.95956C3.65973 9.15482 3.65973 9.4714 3.85499 9.66667C4.05025 9.86193 4.36684 9.86193 4.5621 9.66667L6.76083 7.46793L8.95956 9.66667C9.15482 9.86193 9.4714 9.86193 9.66667 9.66667C9.86193 9.4714 9.86193 9.15482 9.66667 8.95956L7.46794 6.76083L9.66667 4.5621C9.86193 4.36683 9.86193 4.05025 9.66667 3.85499C9.4714 3.65973 9.15482 3.65973 8.95956 3.85499L6.76083 6.05372L4.5621 3.85499Z"
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * `Error`'s `Linear` icon type — a bare X with no surrounding circle, a
 * genuinely different glyph from `DeleteCircleIcon` above, not a stroke
 * version of the same shape (verified by downloading and diffing both
 * assets). Every other type's `Filled`/`Linear` pair is the same glyph
 * rendered solid vs. stroke; `Error` is the one exception in this component.
 */
function CancelIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 8.49019 8.49019"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M0.75 7.74019L4.24509 4.24509M4.24509 4.24509L7.74019 0.75M4.24509 4.24509L0.75 0.75M4.24509 4.24509L7.74019 7.74019"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HelpCircleIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 13.3333 13.3333"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M13.3333 6.66667C13.3333 10.3486 10.3486 13.3333 6.66667 13.3333C2.98477 13.3333 0 10.3486 0 6.66667C0 2.98477 2.98477 0 6.66667 0C10.3486 0 13.3333 2.98477 13.3333 6.66667ZM5.16667 4.41667C5.16667 3.97735 5.33342 3.68027 5.56307 3.48542C5.80359 3.28134 6.1421 3.16667 6.5 3.16667C6.8579 3.16667 7.19641 3.28135 7.43693 3.48543C7.66658 3.68028 7.83333 3.97735 7.83333 4.41667C7.83333 4.73942 7.75578 4.93369 7.65689 5.08202C7.55172 5.23978 7.41383 5.36363 7.21367 5.54339L7.16552 5.58667C6.95364 5.77736 6.69132 6.02125 6.49196 6.37346C6.28769 6.73432 6.16667 7.17551 6.16667 7.74996C6.16667 8.0261 6.39052 8.24996 6.66667 8.24996C6.94281 8.24996 7.16667 8.0261 7.16667 7.74996C7.16667 7.32441 7.25397 7.05728 7.36221 6.86606C7.47535 6.66619 7.62969 6.51427 7.83448 6.32997C7.85308 6.31323 7.87241 6.29598 7.89232 6.27821C8.07584 6.11444 8.30944 5.90597 8.48894 5.63673C8.70255 5.31632 8.83333 4.92726 8.83333 4.41667C8.83333 3.68933 8.54176 3.1114 8.08391 2.72292C7.63692 2.34366 7.05877 2.16667 6.5 2.16667C5.94124 2.16666 5.36308 2.34365 4.91609 2.72291C4.45824 3.11139 4.16667 3.68932 4.16667 4.41667C4.16667 4.69281 4.39052 4.91667 4.66667 4.91667C4.94281 4.91667 5.16667 4.69281 5.16667 4.41667ZM7.04498 10.7504C7.22971 10.5452 7.21307 10.229 7.00782 10.0443C6.80256 9.85955 6.48642 9.87619 6.30169 10.0814L6.29502 10.0888C6.11029 10.2941 6.12693 10.6102 6.33218 10.795C6.53744 10.9797 6.85358 10.9631 7.03831 10.7578L7.04498 10.7504Z"
        fill="currentColor"
      />
    </svg>
  );
}

function HelpCircleLinearIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 14.8333 14.8333"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M5.41667 5.41667C5.41667 3.08332 9.08333 3.08334 9.08333 5.41668C9.08333 7.08334 7.41667 6.74996 7.41667 8.74996M7.41667 11.4233L7.42333 11.4159M14.0833 7.41667C14.0833 11.0986 11.0986 14.0833 7.41667 14.0833C3.73477 14.0833 0.75 11.0986 0.75 7.41667C0.75 3.73477 3.73477 0.75 7.41667 0.75C11.0986 0.75 14.0833 3.73477 14.0833 7.41667Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const TYPE_SOLID_ICONS: Record<
  StatusIndicatorType,
  React.ComponentType<{ className?: string }>
> = {
  [StatusIndicatorType.Caution]: WarningTriangleIcon,
  [StatusIndicatorType.Success]: CheckCircleIcon,
  [StatusIndicatorType.Undefined]: MinusCircleIcon,
  [StatusIndicatorType.InProgress]: ClockIcon,
  [StatusIndicatorType.Error]: DeleteCircleIcon,
  [StatusIndicatorType.Help]: HelpCircleIcon,
};

const TYPE_LINEAR_ICONS: Record<
  StatusIndicatorType,
  React.ComponentType<{ className?: string }>
> = {
  [StatusIndicatorType.Caution]: WarningTriangleLinearIcon,
  [StatusIndicatorType.Success]: CheckCircleLinearIcon,
  [StatusIndicatorType.Undefined]: MinusCircleLinearIcon,
  [StatusIndicatorType.InProgress]: ClockLinearIcon,
  [StatusIndicatorType.Error]: CancelIcon,
  [StatusIndicatorType.Help]: HelpCircleLinearIcon,
};

// ─── Color config ─────────────────────────────────────────────────────────────
// Verified directly per (type, style) cell by downloading the real icon
// assets and reading their baked fill/stroke hex — same discovery method as
// Alert's color tables. Two irregularities found, both kept as literal
// exceptions rather than folded into one clean formula (same "verified, not
// a typo" honesty as Alert's Warning/Filled background and NumberBadge's
// Light text color):
//
// - `Caution`'s `Light`-style label text is `base-900`, not `text-secondary`
//   like every other type's `Light` text.
// - Every type's `Filled`-style icon/dot tint sits one step darker (`-100`)
//   than its own `Light` background (`-50`) — except `Caution` (tint matches
//   its own `Light` background, `warning-50`, exactly) and `Help` (whose
//   `Light` background is itself `-100`, not `-50`, so its tint matches too).

/** Icon color for `Blank`/`Light`/`Outline` styles — always the type's own `-500` swatch. */
const ICON_BASE_CLASSES: Record<StatusIndicatorType, string> = {
  [StatusIndicatorType.Caution]: "text-warning-500",
  [StatusIndicatorType.Success]: "text-success-500",
  [StatusIndicatorType.Undefined]: "text-violet-500",
  [StatusIndicatorType.InProgress]: "text-primary-500",
  [StatusIndicatorType.Error]: "text-error-500",
  [StatusIndicatorType.Help]: "text-base-500",
};

/** Icon color for `Filled` style (icon sits on the type's own `-500` background). */
const ICON_FILLED_CLASSES: Record<StatusIndicatorType, string> = {
  [StatusIndicatorType.Caution]: "text-warning-50",
  [StatusIndicatorType.Success]: "text-success-100",
  [StatusIndicatorType.Undefined]: "text-violet-100",
  [StatusIndicatorType.InProgress]: "text-primary-100",
  [StatusIndicatorType.Error]: "text-error-100",
  [StatusIndicatorType.Help]: "text-base-100",
};

/** Dot fill for `Blank`/`Light`/`Outline` styles — same swatch as `ICON_BASE_CLASSES`, `bg-*` instead of `text-*`. */
const DOT_BASE_CLASSES: Record<StatusIndicatorType, string> = {
  [StatusIndicatorType.Caution]: "bg-warning-500",
  [StatusIndicatorType.Success]: "bg-success-500",
  [StatusIndicatorType.Undefined]: "bg-violet-500",
  [StatusIndicatorType.InProgress]: "bg-primary-500",
  [StatusIndicatorType.Error]: "bg-error-500",
  [StatusIndicatorType.Help]: "bg-base-500",
};

/** Dot fill for `Filled` style — same swatch as `ICON_FILLED_CLASSES`, `bg-*` instead of `text-*`. */
const DOT_FILLED_CLASSES: Record<StatusIndicatorType, string> = {
  [StatusIndicatorType.Caution]: "bg-warning-50",
  [StatusIndicatorType.Success]: "bg-success-100",
  [StatusIndicatorType.Undefined]: "bg-violet-100",
  [StatusIndicatorType.InProgress]: "bg-primary-100",
  [StatusIndicatorType.Error]: "bg-error-100",
  [StatusIndicatorType.Help]: "bg-base-100",
};

const LIGHT_BG_CLASSES: Record<StatusIndicatorType, string> = {
  [StatusIndicatorType.Caution]: "bg-warning-50",
  [StatusIndicatorType.Success]: "bg-success-100",
  [StatusIndicatorType.Undefined]: "bg-violet-50",
  [StatusIndicatorType.InProgress]: "bg-primary-50",
  [StatusIndicatorType.Error]: "bg-error-50",
  [StatusIndicatorType.Help]: "bg-base-100",
};

const FILLED_BG_CLASSES: Record<StatusIndicatorType, string> = {
  [StatusIndicatorType.Caution]: "bg-warning-500",
  [StatusIndicatorType.Success]: "bg-success-500",
  [StatusIndicatorType.Undefined]: "bg-violet-500",
  [StatusIndicatorType.InProgress]: "bg-primary-500",
  [StatusIndicatorType.Error]: "bg-error-500",
  [StatusIndicatorType.Help]: "bg-base-500",
};

/** `Light`-style label text — `Caution` is the one exception (see note above). */
const LIGHT_TEXT_CLASSES: Record<StatusIndicatorType, string> = {
  [StatusIndicatorType.Caution]: "text-base-900",
  [StatusIndicatorType.Success]: "text-text-secondary",
  [StatusIndicatorType.Undefined]: "text-text-secondary",
  [StatusIndicatorType.InProgress]: "text-text-secondary",
  [StatusIndicatorType.Error]: "text-text-secondary",
  [StatusIndicatorType.Help]: "text-text-secondary",
};

// `Blank` never carries padding (bare icon + label). `Light`/`Outline`/`Filled`
// pad the pill — standardized on one padding per icon-type family rather than
// literally reproducing a Figma-side inconsistency (`Caution`/`Help` used a
// symmetric `px-6` in the source file where every other type used an
// asymmetric `pl-6 pr-8`; same "standardize, don't replicate the
// inconsistency" call as `Badge`'s icon-slot padding).
const PADDED_ICON_ROW = "py-0.5 pl-1.5 pr-2";
const PADDED_DOT_ROW = "py-0.5 pl-1.5 pr-2.5";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface StatusIndicatorProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Label text */
  children: React.ReactNode;
  type?: StatusIndicatorType;
  variant?: StatusIndicatorVariant;
  iconType?: StatusIndicatorIconType;
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const StatusIndicator = React.forwardRef<
  HTMLSpanElement,
  StatusIndicatorProps
>(
  (
    {
      children,
      type = StatusIndicatorType.Caution,
      variant = StatusIndicatorVariant.Blank,
      iconType = StatusIndicatorIconType.Filled,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    const isDot = iconType === StatusIndicatorIconType.Dot;
    const isFilledStyle = variant === StatusIndicatorVariant.Filled;
    const isLightStyle = variant === StatusIndicatorVariant.Light;

    const bgClass = isLightStyle
      ? LIGHT_BG_CLASSES[type]
      : isFilledStyle
        ? FILLED_BG_CLASSES[type]
        : undefined;

    const textClass = isFilledStyle
      ? type === StatusIndicatorType.InProgress
        ? "text-primary-foreground"
        : type === StatusIndicatorType.Caution
          ? "text-warning-foreground"
          : "text-text-quaternary"
      : isLightStyle
        ? LIGHT_TEXT_CLASSES[type]
        : "text-text-secondary";

    const iconColorClass = isFilledStyle
      ? ICON_FILLED_CLASSES[type]
      : ICON_BASE_CLASSES[type];
    const dotColorClass = isFilledStyle
      ? DOT_FILLED_CLASSES[type]
      : DOT_BASE_CLASSES[type];

    const Icon =
      iconType === StatusIndicatorIconType.Linear
        ? TYPE_LINEAR_ICONS[type]
        : TYPE_SOLID_ICONS[type];

    return (
      <span
        ref={ref}
        {...props}
        id={id}
        className={cn(
          "inline-flex w-fit shrink-0 items-center rounded-full font-arimo font-medium text-paragraph-s",
          isDot ? "gap-0.5" : "gap-1.5",
          variant === StatusIndicatorVariant.Outline &&
            "border border-solid border-border-200",
          variant !== StatusIndicatorVariant.Blank &&
            (isDot ? PADDED_DOT_ROW : PADDED_ICON_ROW),
          bgClass,
          textClass,
          className,
        )}
      >
        {isDot ? (
          <span
            className={cn("size-1.5 shrink-0 rounded-full", dotColorClass)}
          />
        ) : (
          <span
            className={cn(
              "flex size-4 shrink-0 items-center justify-center",
              iconColorClass,
            )}
          >
            <Icon className="size-4" />
          </span>
        )}
        <span className="truncate">{children}</span>
      </span>
    );
  },
);

StatusIndicator.displayName = "StatusIndicator";

export default StatusIndicator;
