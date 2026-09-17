"use client";

import React from "react";

import { cn } from "@/lib/utils";
import { Avatar, AvatarColor, AvatarSize, AvatarType, type AvatarProps } from "./avatar";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const AvatarGroupSize = {
  ThreeXSmall: "3x-small",
  TwoXSmall: "2x-small",
  ExtraSmall: "extra-small",
  Small: "small",
  Medium: "medium",
  Large: "large",
} as const;
export type AvatarGroupSize = (typeof AvatarGroupSize)[keyof typeof AvatarGroupSize];

// ─── Size config ──────────────────────────────────────────────────────────────

const GROUP_SIZE_TO_AVATAR_SIZE: Record<AvatarGroupSize, AvatarSize> = {
  [AvatarGroupSize.ThreeXSmall]: AvatarSize.Size16,
  [AvatarGroupSize.TwoXSmall]: AvatarSize.Size20,
  [AvatarGroupSize.ExtraSmall]: AvatarSize.Size24,
  [AvatarGroupSize.Small]: AvatarSize.Size32,
  [AvatarGroupSize.Medium]: AvatarSize.Size40,
  [AvatarGroupSize.Large]: AvatarSize.Size48,
};

/** Negative right-margin overlap per size — verified directly against Figma for all six. */
const OVERLAP_CLASSES: Record<AvatarGroupSize, string> = {
  [AvatarGroupSize.ThreeXSmall]: "mr-[-8px]",
  [AvatarGroupSize.TwoXSmall]: "mr-[-9px]",
  [AvatarGroupSize.ExtraSmall]: "mr-[-10px]",
  [AvatarGroupSize.Small]: "mr-[-14px]",
  [AvatarGroupSize.Medium]: "mr-[-16px]",
  [AvatarGroupSize.Large]: "mr-[-18px]",
};

// ─── Types ────────────────────────────────────────────────────────────────────

export type AvatarGroupItem = Pick<
  AvatarProps,
  "type" | "src" | "alt" | "initials" | "color"
>;

export interface AvatarGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  items: AvatarGroupItem[];
  size?: AvatarGroupSize;
  /** How many avatars to show before collapsing the rest into a "+N" badge */
  max?: number;
  className?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const AvatarGroup = React.forwardRef<HTMLDivElement, AvatarGroupProps>(
  ({ items, size = AvatarGroupSize.Large, max = 6, className, ...props }, ref) => {
    const avatarSize = GROUP_SIZE_TO_AVATAR_SIZE[size];
    const overlapClass = OVERLAP_CLASSES[size];
    const visible = items.slice(0, max);
    const overflow = items.length - visible.length;

    return (
      <div ref={ref} {...props} className={cn("flex items-center", className)}>
        {visible.map((item, index) => (
          <Avatar
            key={index}
            type={item.type ?? AvatarType.Photo}
            size={avatarSize}
            color={item.color ?? AvatarColor.GrayDefault}
            src={item.src}
            alt={item.alt}
            initials={item.initials}
            className={cn(
              "ring-2 ring-bg-0",
              (index < visible.length - 1 || overflow > 0) && overlapClass,
            )}
          />
        ))}
        {overflow > 0 && (
          <Avatar
            type={AvatarType.Initials}
            size={avatarSize}
            color={AvatarColor.GrayDefault}
            initials={`+${overflow}`}
            className="ring-2 ring-bg-0"
          />
        )}
      </div>
    );
  },
);

AvatarGroup.displayName = "AvatarGroup";

export default AvatarGroup;
