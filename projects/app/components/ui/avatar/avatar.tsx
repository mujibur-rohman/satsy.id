"use client";

import React from "react";

import { cn } from "@/lib/utils";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const AvatarType = {
  Photo: "photo",
  Initials: "initials",
  /** Neutral fallback silhouette — used when there's no photo or initials to show */
  Icon: "icon",
} as const;
export type AvatarType = (typeof AvatarType)[keyof typeof AvatarType];

export const AvatarColor = {
  GrayDefault: "gray-default",
  Primary: "primary",
  Info: "info",
  Success: "success",
  Warning: "warning",
  Error: "error",
} as const;
export type AvatarColor = (typeof AvatarColor)[keyof typeof AvatarColor];

/**
 * Named directly by pixel value (not a T-shirt scale) — Figma's own "Avatar" variant
 * axis is literal ("Size=40px", "Size=80px", …), and eleven tiers don't collapse
 * cleanly onto the XS–XL scale the rest of the library uses (Button, Checkbox, …).
 */
export const AvatarSize = {
  Size16: 16,
  Size20: 20,
  Size24: 24,
  Size32: 32,
  Size36: 36,
  Size40: 40,
  Size48: 48,
  Size56: 56,
  Size64: 64,
  Size72: 72,
  Size80: 80,
} as const;
export type AvatarSize = (typeof AvatarSize)[keyof typeof AvatarSize];

// ─── Local icons ──────────────────────────────────────────────────────────────
// Both traced from real vector data downloaded from Figma's exported asset URLs
// (`get_design_context` returned flattened raster-looking `<img>` tags, but the
// underlying assets were actual SVGs) — not hand-approximated. `gradientId` is
// threaded through so multiple `Avatar`s on one page don't collide on the same
// `<linearGradient>`/`<radialGradient>` id.

/** Traced from the "Verification Badge" asset used by every `indicator` avatar. */
function VerificationBadgeIcon({
  className,
  gradientId,
}: {
  className?: string;
  gradientId: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 13.4909 13.9252"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M5.29916 1.22431C6.06909 0.358642 7.42181 0.358641 8.19174 1.22431C8.38058 1.43675 8.66995 1.53123 8.9476 1.4704C10.0796 1.22221 11.1745 2.01737 11.2884 3.1706C11.3163 3.45339 11.495 3.69914 11.7552 3.81317C12.8169 4.27775 13.2354 5.56518 12.6497 6.56513C12.506 6.81041 12.506 7.11476 12.6497 7.36005C13.2354 8.36 12.8169 9.64742 11.7552 10.112C11.495 10.226 11.3163 10.4718 11.2884 10.7546C11.1745 11.9078 10.0796 12.703 8.9476 12.4548C8.66995 12.3939 8.38058 12.4884 8.19174 12.7009C7.42181 13.5665 6.06909 13.5665 5.29916 12.7009C5.11032 12.4884 4.82096 12.3939 4.5433 12.4548C3.4113 12.703 2.31642 11.9078 2.20248 10.7546C2.17459 10.4718 1.99595 10.226 1.73569 10.112C0.673999 9.64742 0.255491 8.36 0.841156 7.36005C0.984872 7.11476 0.984872 6.81041 0.841156 6.56513C0.255492 5.56518 0.673999 4.27775 1.73569 3.81317C1.99595 3.69914 2.17459 3.45339 2.20248 3.1706C2.31642 2.01737 3.4113 1.22221 4.5433 1.4704C4.82096 1.53123 5.11032 1.43675 5.29916 1.22431Z"
        fill={`url(#${gradientId})`}
        stroke="#ffffff"
        strokeWidth="1.15"
      />
      <path
        d="M3.9017 7.36885L5.66212 9.12925L9.5892 5.3376"
        stroke="#ffffff"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <defs>
        <linearGradient
          id={gradientId}
          x1="6.74545"
          y1="0.462588"
          x2="6.74545"
          y2="13.4626"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#24BDFF" />
          <stop offset="1" stopColor="#0095FF" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Traced from the `AvatarType.Icon` (neutral silhouette) asset, gray-gradient variant. */
function AvatarPlaceholderIcon({
  className,
  gradientId,
}: {
  className?: string;
  gradientId: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M40 20C40 31.0457 31.0457 40 20 40C8.9543 40 0 31.0457 0 20C0 8.9543 8.9543 0 20 0C31.0457 0 40 8.9543 40 20Z"
        fill={`url(#${gradientId})`}
      />
      <path
        d="M3.78599 31.7117C7.41938 28.0241 13.3282 25.625 20 25.625C26.6718 25.625 32.5806 28.0241 36.214 31.7117C32.5806 36.7331 26.6718 40 20 40C13.3282 40 7.41938 36.7331 3.78599 31.7117Z"
        fill="#F2F4F7"
      />
      <path
        d="M20 6.875C15.5127 6.875 11.875 10.5127 11.875 15C11.875 19.4873 15.5127 23.125 20 23.125C24.4873 23.125 28.125 19.4873 28.125 15C28.125 10.5127 24.4873 6.875 20 6.875Z"
        fill="#F9FAFB"
      />
      <defs>
        <radialGradient
          id={gradientId}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(20 10) rotate(90) scale(30)"
        >
          <stop stopColor="#E4E7EC" />
          <stop offset="1" stopColor="#CED2DA" />
        </radialGradient>
      </defs>
    </svg>
  );
}

// ─── Size config ──────────────────────────────────────────────────────────────
// Literal complete Tailwind class strings per size (not string-interpolated) so
// the JIT scanner can find them — same reasoning as every arbitrary-value class
// elsewhere in this library.

const DIMENSION_CLASSES: Record<AvatarSize, string> = {
  [AvatarSize.Size16]: "size-[16px]",
  [AvatarSize.Size20]: "size-[20px]",
  [AvatarSize.Size24]: "size-[24px]",
  [AvatarSize.Size32]: "size-[32px]",
  [AvatarSize.Size36]: "size-[36px]",
  [AvatarSize.Size40]: "size-[40px]",
  [AvatarSize.Size48]: "size-[48px]",
  [AvatarSize.Size56]: "size-[56px]",
  [AvatarSize.Size64]: "size-[64px]",
  [AvatarSize.Size72]: "size-[72px]",
  [AvatarSize.Size80]: "size-[80px]",
};

/**
 * Indicator badge size per avatar size. Anchored at the three sizes verified
 * directly against Figma (16→6px, 40→13px, 80→24px) and linearly interpolated
 * for the rest — the intermediate values were not individually checked.
 */
const INDICATOR_SIZE_CLASSES: Record<AvatarSize, string> = {
  [AvatarSize.Size16]: "size-[6px]",
  [AvatarSize.Size20]: "size-[7px]",
  [AvatarSize.Size24]: "size-[8px]",
  [AvatarSize.Size32]: "size-[11px]",
  [AvatarSize.Size36]: "size-[12px]",
  [AvatarSize.Size40]: "size-[13px]",
  [AvatarSize.Size48]: "size-[15px]",
  [AvatarSize.Size56]: "size-[17px]",
  [AvatarSize.Size64]: "size-[20px]",
  [AvatarSize.Size72]: "size-[22px]",
  [AvatarSize.Size80]: "size-[24px]",
};

/**
 * Initials font size per avatar size. Verified directly against Figma at
 * 24px→caption, 32px→paragraph-s, 40px→paragraph-l, 48px→subtitle (the
 * `AvatarGroup` "+N" badge and the standalone `Initials` avatar agree on all
 * four). The pattern — one type-scale step per avatar size step — is extended
 * to the remaining seven sizes; those seven were not individually verified.
 */
const INITIALS_TEXT_CLASSES: Record<AvatarSize, string> = {
  [AvatarSize.Size16]: "text-[8px] leading-[16px]",
  [AvatarSize.Size20]: "text-[11px] leading-[16px]",
  [AvatarSize.Size24]: "text-caption",
  [AvatarSize.Size32]: "text-paragraph-s",
  [AvatarSize.Size36]: "text-paragraph-m",
  [AvatarSize.Size40]: "text-paragraph-l",
  [AvatarSize.Size48]: "text-subtitle",
  [AvatarSize.Size56]: "text-h6",
  [AvatarSize.Size64]: "text-h5",
  [AvatarSize.Size72]: "text-h4",
  [AvatarSize.Size80]: "text-h3",
};

/**
 * Ring border color per `color`. `Info`/`Success`/`Warning` fall back to the raw
 * palette scale (`border-info-500`, …) — there's no `border-info`/`border-success`/
 * `border-warning` semantic token, same gap `Accordion`'s `text-warning-500` hit.
 */
const RING_COLOR_CLASSES: Record<AvatarColor, string> = {
  [AvatarColor.GrayDefault]: "border-border-200",
  [AvatarColor.Primary]: "border-border-primary",
  [AvatarColor.Info]: "border-info-500",
  [AvatarColor.Success]: "border-success-500",
  [AvatarColor.Warning]: "border-warning-500",
  [AvatarColor.Error]: "border-border-error",
};

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AvatarProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "color"> {
  type?: AvatarType;
  size?: AvatarSize;
  color?: AvatarColor;
  /** `type={AvatarType.Photo}` only */
  src?: string;
  /** `type={AvatarType.Photo}` only */
  alt?: string;
  /** `type={AvatarType.Initials}` only, e.g. `"MK"` */
  initials?: string;
  /** Shows the blue "verified" badge in the bottom-right corner */
  indicator?: boolean;
  className?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const Avatar = React.forwardRef<HTMLDivElement, AvatarProps>(
  (
    {
      type = AvatarType.Icon,
      size = AvatarSize.Size40,
      color = AvatarColor.GrayDefault,
      src,
      alt = "",
      initials,
      indicator = false,
      className,
      ...props
    },
    ref,
  ) => {
    const gradientId = React.useId();

    return (
      <div
        ref={ref}
        {...props}
        className={cn(
          "relative inline-flex shrink-0 rounded-full",
          DIMENSION_CLASSES[size],
          className,
        )}
      >
        <div
          className={cn(
            "size-full overflow-hidden rounded-full border-2 border-solid",
            RING_COLOR_CLASSES[color],
            type !== AvatarType.Icon && "bg-bg-100",
          )}
        >
          {type === AvatarType.Photo && (
            <img src={src} alt={alt} className="size-full object-cover" />
          )}
          {type === AvatarType.Initials && (
            <span
              className={cn(
                "flex size-full items-center justify-center font-arimo font-medium text-text-secondary",
                INITIALS_TEXT_CLASSES[size],
              )}
            >
              {initials}
            </span>
          )}
          {type === AvatarType.Icon && (
            <AvatarPlaceholderIcon gradientId={`${gradientId}-icon`} className="size-full" />
          )}
        </div>

        {indicator && (
          <VerificationBadgeIcon
            gradientId={`${gradientId}-badge`}
            className={cn("absolute bottom-0 right-0", INDICATOR_SIZE_CLASSES[size])}
          />
        )}
      </div>
    );
  },
);

Avatar.displayName = "Avatar";

export default Avatar;
