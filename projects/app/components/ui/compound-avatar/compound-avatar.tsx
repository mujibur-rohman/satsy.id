"use client";

/**
 * CompoundAvatar — compound-API Avatar using @radix-ui/react-avatar.
 *
 * Styled to exactly match the flat `Avatar` component's structure and tokens:
 * - Outer: `relative inline-flex shrink-0 rounded-full` + size class
 * - Inner: `size-full overflow-hidden rounded-full border-2 border-solid` + ring color + `bg-bg-100`
 * - Image: `size-full object-cover`
 * - Fallback: `flex size-full items-center justify-center font-arimo font-medium text-text-secondary` + size text
 *
 * Use when `src` may be null/undefined and you need the Radix fallback chain
 * (image → initials → placeholder) — the flat `Avatar` cannot do this reactively.
 *
 * API:
 *   <CompoundAvatar size={AvatarSize.Size40} color={AvatarColor.GrayDefault}>
 *     <CompoundAvatarImage src={user.photo} alt={user.name} />
 *     <CompoundAvatarFallback size={AvatarSize.Size40}>MK</CompoundAvatarFallback>
 *   </CompoundAvatar>
 */

import * as AvatarPrimitive from "@radix-ui/react-avatar";
import React from "react";

import { cn } from "@/lib/utils";
import { AvatarColor, AvatarSize } from "../avatar/avatar";

export { AvatarColor, AvatarSize };

// ─── Size / color tables (exact copies from Avatar) ───────────────────────────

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

const RING_COLOR_CLASSES: Record<AvatarColor, string> = {
  [AvatarColor.GrayDefault]: "border-border-200",
  [AvatarColor.Primary]: "border-border-primary",
  [AvatarColor.Info]: "border-info-500",
  [AvatarColor.Success]: "border-success-500",
  [AvatarColor.Warning]: "border-warning-500",
  [AvatarColor.Error]: "border-border-error",
};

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

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CompoundAvatarProps
  extends React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Root> {
  size?: AvatarSize;
  color?: AvatarColor;
}

export type CompoundAvatarImageProps = React.ComponentPropsWithoutRef<
  typeof AvatarPrimitive.Image
>;

export interface CompoundAvatarFallbackProps
  extends React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Fallback> {
  /** Pass the same `size` as the parent `CompoundAvatar` to get the correct initials text scale. */
  size?: AvatarSize;
}

// ─── CompoundAvatar ───────────────────────────────────────────────────────────
// Matches flat Avatar's two-div structure:
//   outer: relative inline-flex shrink-0 rounded-full + dimension
//   inner (AvatarPrimitive.Root): size-full overflow-hidden rounded-full border-2 + ring + bg-bg-100

const CompoundAvatar = React.forwardRef<
  HTMLDivElement,
  CompoundAvatarProps
>(
  (
    {
      className,
      size = AvatarSize.Size40,
      color = AvatarColor.GrayDefault,
      children,
      ...props
    },
    ref,
  ) => (
    <div
      ref={ref}
      className={cn(
        "relative inline-flex shrink-0 rounded-full",
        DIMENSION_CLASSES[size],
        className,
      )}
    >
      <AvatarPrimitive.Root
        className={cn(
          "size-full overflow-hidden rounded-full border-2 border-solid bg-bg-100",
          RING_COLOR_CLASSES[color],
        )}
        {...props}
      >
        {children}
      </AvatarPrimitive.Root>
    </div>
  ),
);
CompoundAvatar.displayName = "CompoundAvatar";

// ─── CompoundAvatarImage ──────────────────────────────────────────────────────
// Matches flat Avatar's `<img>` — `size-full object-cover`

const CompoundAvatarImage = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Image>,
  CompoundAvatarImageProps
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Image
    ref={ref}
    className={cn("size-full object-cover", className)}
    {...props}
  />
));
CompoundAvatarImage.displayName = "CompoundAvatarImage";

// ─── CompoundAvatarFallback ───────────────────────────────────────────────────
// Matches flat Avatar's initials span — font-arimo font-medium text-text-secondary + size text scale

const CompoundAvatarFallback = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Fallback>,
  CompoundAvatarFallbackProps
>(({ className, size = AvatarSize.Size40, children, ...props }, ref) => (
  <AvatarPrimitive.Fallback
    ref={ref}
    className={cn(
      "flex size-full items-center justify-center font-arimo font-medium text-text-secondary",
      INITIALS_TEXT_CLASSES[size],
      className,
    )}
    {...props}
  >
    {children}
  </AvatarPrimitive.Fallback>
));
CompoundAvatarFallback.displayName = "CompoundAvatarFallback";

export { CompoundAvatar, CompoundAvatarImage, CompoundAvatarFallback };
