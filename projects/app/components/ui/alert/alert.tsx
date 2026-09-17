"use client";

import React from "react";

import { cn } from "@/lib/utils";
import { Typography, TypographyVariant, TypographyWeight } from "../typography";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const AlertType = {
  Success: "success",
  Info: "info",
  Warning: "warning",
  Error: "error",
  AI: "ai",
} as const;
export type AlertType = (typeof AlertType)[keyof typeof AlertType];

/**
 * Figma calls this axis "Style" with values `Linear`/`Light`/`Filled` — kept
 * as its own enum (not reused from `Badge`/`NumberBadge`'s `BadgeVariant`)
 * because `Linear` behaves differently than `Outline`: it's a white card with
 * a border and a subtle shadow, not a transparent fill.
 */
export const AlertVariant = {
  Linear: "linear",
  Light: "light",
  Filled: "filled",
} as const;
export type AlertVariant = (typeof AlertVariant)[keyof typeof AlertVariant];

// ─── Local icons ──────────────────────────────────────────────────────────────
// Each traced from the real downloaded vector for its type (not hand-approximated
// — same discovery pattern as Avatar's badge icons and Chip's close icon).
// Success/Error use a "circle with a shape cut out of it" fill-rule="evenodd"
// path (the cutout is what reads as the checkmark/exclamation mark, with
// whatever sits behind the icon showing through) — reproduced exactly via
// `currentColor`, which is what lets the same path serve every `variant`
// (light-on-dark for `Filled`, colored-on-white elsewhere) instead of needing
// a separately-baked asset per `type`×`variant` cell like Figma's export.

function SuccessIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M20 10C20 15.5228 15.5228 20 10 20C4.47715 20 0 15.5228 0 10C0 4.47715 4.47715 0 10 0C15.5228 0 20 4.47715 20 10ZM15.5607 7.06066C15.8536 6.76777 15.8536 6.29289 15.5607 6C15.2678 5.70711 14.7929 5.70711 14.5 6L8.03033 12.4697L5.56066 10C5.26777 9.70711 4.79289 9.70711 4.5 10C4.20711 10.2929 4.20711 10.7678 4.5 11.0607L7.5 14.0607C7.79289 14.3536 8.26777 14.3536 8.56066 14.0607L15.5607 7.06066Z"
        fill="currentColor"
      />
    </svg>
  );
}

function AlertInfoIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10 20C15.5228 20 20 15.5228 20 10C20 4.47715 15.5228 0 10 0C4.47715 0 0 4.47715 0 10C0 15.5228 4.47715 20 10 20ZM10 7C10.5523 7 11 6.55228 11 6C11 5.44772 10.5523 5 10 5C9.44772 5 9 5.44772 9 6C9 6.55228 9.44772 7 10 7ZM10 9C9.44772 9 9 9.44772 9 10V14C9 14.5523 9.44772 15 10 15C10.5523 15 11 14.5523 11 14V10C11 9.44772 10.5523 9 10 9Z"
        fill="currentColor"
      />
    </svg>
  );
}

function AlertWarningTriangleIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 21 18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M2.00297 17.9877H18.0889C19.6269 17.9877 20.5893 16.3241 19.8227 14.9908L11.7797 1.00306C11.0107 -0.334354 9.08112 -0.334351 8.31211 1.00306L0.26916 14.9908C-0.497505 16.3241 0.464941 17.9877 2.00297 17.9877ZM10.7959 5.98779C10.7959 5.57358 10.4601 5.23779 10.0459 5.23779C9.63169 5.23779 9.2959 5.57358 9.2959 5.98779V9.98779C9.2959 10.402 9.63169 10.7378 10.0459 10.7378C10.4601 10.7378 10.7959 10.402 10.7959 9.98779V5.98779ZM10.6134 14.4884C10.8905 14.1805 10.8655 13.7063 10.5576 13.4292C10.2497 13.1521 9.77549 13.1771 9.49841 13.485L9.48841 13.4961C9.21133 13.804 9.2363 14.2782 9.5442 14.5553C9.85209 14.8324 10.3263 14.8074 10.6034 14.4995L10.6134 14.4884Z"
        fill="currentColor"
      />
    </svg>
  );
}

function ErrorIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M20 10C20 15.5228 15.5228 20 10 20C4.47715 20 0 15.5228 0 10C0 4.47715 4.47715 0 10 0C15.5228 0 20 4.47715 20 10ZM10.75 5C10.75 4.58579 10.4142 4.25 10 4.25C9.58579 4.25 9.25 4.58579 9.25 5V11C9.25 11.4142 9.58579 11.75 10 11.75C10.4142 11.75 10.75 11.4142 10.75 11V5ZM10.5675 15.5006C10.8446 15.1927 10.8196 14.7185 10.5117 14.4414C10.2038 14.1643 9.72963 14.1893 9.45253 14.4972L9.44253 14.5083C9.16544 14.8162 9.19039 15.2904 9.49827 15.5675C9.80616 15.8446 10.2804 15.8196 10.5575 15.5117L10.5675 15.5006Z"
        fill="currentColor"
      />
    </svg>
  );
}

function AISparkIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M10 0C9.41537 5.26172 5.26172 9.41537 0 10C5.26172 10.5846 9.41537 14.7383 10 20C10.5846 14.7383 14.7383 10.5846 20 10C14.7383 9.41537 10.5846 5.26172 10 0Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Traced from the shared "cancel" vector reused by every Alert variant — same convention as Chip's local `CloseIcon`. */
function AlertCloseIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 12 12"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M1 11L6 6M6 6L11 1M6 6L1 1M6 6L11 11"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const TYPE_ICONS: Record<
  AlertType,
  React.ComponentType<{ className?: string }>
> = {
  [AlertType.Success]: SuccessIcon,
  [AlertType.Info]: AlertInfoIcon,
  [AlertType.Warning]: AlertWarningTriangleIcon,
  [AlertType.Error]: ErrorIcon,
  [AlertType.AI]: AISparkIcon,
};

// ─── Color config ─────────────────────────────────────────────────────────────
// Verified directly per (type, variant) cell — the icon and background colors
// do NOT follow one clean formula (see the two irregularities called out
// below), so these are literal lookup tables rather than a derived formula.
//
// `Info`'s type color is the brand `primary` red, not a blue "info" hue —
// confirmed by downloading the actual icon asset (`fill="#C73A34"`, which is
// exactly `primary-500`). `AI` uses the `indigo` palette scale, which exists
// in `tokens.json` alongside the six semantic colors but isn't one of them.

/** `Linear` and `Light` share the same icon color (the type's `-500` swatch). */
const ICON_COLOR_BASE: Record<AlertType, string> = {
  [AlertType.Success]: "text-success-500",
  [AlertType.Info]: "text-primary-500",
  [AlertType.Warning]: "text-warning-500",
  [AlertType.Error]: "text-error-500",
  [AlertType.AI]: "text-indigo-500",
};

/**
 * `Filled`'s icon color per type — irregular by design, not a single rule:
 * Success/Error/AI use their `-50` tint (light-on-solid, since the icon's a
 * "cutout" shape that lets the solid background show through the cutout),
 * Info is literal white (`fill="white"` in the Figma asset, not `primary-50`),
 * and Warning uses `text-text-primary` (dark) because `Filled`+`Warning`'s
 * background (`warning-400`) is too light for a light icon or white text.
 */
const ICON_COLOR_FILLED: Record<AlertType, string> = {
  [AlertType.Success]: "text-success-50",
  [AlertType.Info]: "text-white",
  [AlertType.Warning]: "text-text-primary",
  [AlertType.Error]: "text-error-50",
  [AlertType.AI]: "text-indigo-50",
};

const LIGHT_BG_CLASSES: Record<AlertType, string> = {
  [AlertType.Success]: "bg-success-50",
  [AlertType.Info]: "bg-primary-50",
  [AlertType.Warning]: "bg-warning-50",
  [AlertType.Error]: "bg-error-50",
  [AlertType.AI]: "bg-indigo-50",
};

/** `Warning`'s Filled background is `-400`, not `-500` like every other type — verified, not a typo. */
const FILLED_BG_CLASSES: Record<AlertType, string> = {
  [AlertType.Success]: "bg-success-500",
  [AlertType.Info]: "bg-primary-500",
  [AlertType.Warning]: "bg-warning-400",
  [AlertType.Error]: "bg-error-500",
  [AlertType.AI]: "bg-indigo-500",
};

/** `Filled` description color — the tint that pairs with each type's Filled background. */
const FILLED_DESCRIPTION_CLASSES: Record<AlertType, string> = {
  [AlertType.Success]: "text-success-50",
  [AlertType.Info]: "text-primary-foreground",
  [AlertType.Warning]: "text-[#1a232d]",
  [AlertType.Error]: "text-error-50",
  [AlertType.AI]: "text-indigo-50",
};

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AlertAction {
  label: string;
  onClick?: () => void;
}

export interface AlertProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  type?: AlertType;
  variant?: AlertVariant;
  title: React.ReactNode;
  /** Omit to hide the description row entirely — same "presence controls the row" convention as `Accordion`'s `hintMessage` */
  description?: React.ReactNode;
  /** Omit for no actions row */
  actions?: AlertAction[];
  /** `"bottom"` stacks actions under the text; `"right"` places them inline beside it */
  actionsPosition?: "bottom" | "right";
  /** Presence renders the dismiss (×) button — same "presence renders the affordance" convention as `Chip`'s `onRemove` */
  onClose?: () => void;
  /** Overrides the default per-`type` icon, rendered at 24px */
  icon?: React.ReactNode;
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const Alert = React.forwardRef<HTMLDivElement, AlertProps>(
  (
    {
      type = AlertType.Info,
      variant = AlertVariant.Linear,
      title,
      description,
      actions,
      actionsPosition = "bottom",
      onClose,
      icon,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    const isFilled = variant === AlertVariant.Filled;
    // `Filled`+`Warning` is the one irregular cell in the whole color table: its
    // background (`warning-400`) is too light for white text, so title/actions
    // stay dark instead of inverting like every other `Filled` type — verified
    // directly against Figma (title `#141c25`, actions `#141c25`), not a formula.
    const isFilledWarning = isFilled && type === AlertType.Warning;
    const isRight = actionsPosition === "right";
    const TypeIcon = TYPE_ICONS[type];

    const iconColorClass = isFilled
      ? ICON_COLOR_FILLED[type]
      : ICON_COLOR_BASE[type];
    const titleColorClass = isFilled
      ? isFilledWarning || type === AlertType.Info
        ? "text-text-primary"
        : "text-text-quaternary"
      : "text-text-primary";
    const descriptionColorClass = isFilled
      ? FILLED_DESCRIPTION_CLASSES[type]
      : "text-text-secondary";
    const actionColorClass = isFilled
      ? isFilledWarning || type === AlertType.Info
        ? "text-text-primary"
        : "text-text-quaternary"
      : "text-text-secondary";

    const renderedActions =
      actions && actions.length > 0 ? (
        <div
          className={cn(
            "flex shrink-0 items-center gap-5",
            isRight ? "justify-end" : "pb-1.5",
          )}
        >
          {actions.map((action, i) => (
            <button key={i} type="button" onClick={action.onClick} className="shrink-0">
              <Typography
                as="span"
                variant={TypographyVariant.ParagraphM}
                weight={TypographyWeight.Medium}
                className={cn("whitespace-nowrap underline", actionColorClass)}
              >
                {action.label}
              </Typography>
            </button>
          ))}
        </div>
      ) : null;

    return (
      <div
        ref={ref}
        {...props}
        id={id}
        className={cn(
          "flex flex-col gap-1 rounded-xl p-4 font-arimo",
          isFilled
            ? FILLED_BG_CLASSES[type]
            : variant === AlertVariant.Light
              ? LIGHT_BG_CLASSES[type]
              : "border border-solid border-border-200 bg-bg-0 shadow-button",
          className,
        )}
      >
        <div className="flex w-full items-start gap-1">
          <div className="flex flex-1 items-start gap-2">
            <div className="flex shrink-0 items-center pt-0.5">
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center",
                  iconColorClass,
                )}
              >
                {icon ?? <TypeIcon className="size-6" />}
              </span>
            </div>

            <div
              className={cn(
                "flex flex-1 items-start",
                isRight
                  ? "flex-row items-center gap-3"
                  : "flex-col justify-center gap-3",
              )}
            >
              <div className="flex w-full flex-1 flex-col items-start gap-1">
                <Typography
                  variant={TypographyVariant.Subtitle}
                  weight={TypographyWeight.Medium}
                  className={cn("w-full", titleColorClass)}
                >
                  {title}
                </Typography>
                {description && (
                  <Typography
                    variant={TypographyVariant.ParagraphM}
                    className={cn("w-full", descriptionColorClass)}
                  >
                    {description}
                  </Typography>
                )}
              </div>
              {renderedActions}
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              aria-label="Dismiss"
              onClick={onClose}
              className={cn(
                "flex size-6 shrink-0 items-center justify-center",
                actionColorClass,
              )}
            >
              <AlertCloseIcon className="size-3" />
            </button>
          )}
        </div>
      </div>
    );
  },
);

Alert.displayName = "Alert";

export default Alert;
