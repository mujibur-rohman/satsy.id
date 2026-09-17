"use client";

import { cva } from "class-variance-authority";
import React from "react";

import { cn } from "@/lib/utils";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const TypographyVariant = {
  H1: "h1",
  H2: "h2",
  H3: "h3",
  H4: "h4",
  H5: "h5",
  H6: "h6",
  Subtitle: "subtitle",
  ParagraphL: "paragraph-l",
  ParagraphM: "paragraph-m",
  ParagraphS: "paragraph-s",
  Caption: "caption",
} as const;
export type TypographyVariant = (typeof TypographyVariant)[keyof typeof TypographyVariant];

export const TypographyWeight = {
  Regular: "regular",
  Medium: "medium",
  SemiBold: "semibold",
  Bold: "bold",
} as const;
export type TypographyWeight = (typeof TypographyWeight)[keyof typeof TypographyWeight];

// ─── Default element per variant ─────────────────────────────────────────────

const VARIANT_TAG: Record<TypographyVariant, React.ElementType> = {
  [TypographyVariant.H1]: "h1",
  [TypographyVariant.H2]: "h2",
  [TypographyVariant.H3]: "h3",
  [TypographyVariant.H4]: "h4",
  [TypographyVariant.H5]: "h5",
  [TypographyVariant.H6]: "h6",
  [TypographyVariant.Subtitle]: "p",
  [TypographyVariant.ParagraphL]: "p",
  [TypographyVariant.ParagraphM]: "p",
  [TypographyVariant.ParagraphS]: "p",
  [TypographyVariant.Caption]: "span",
};

// ─── Variants ─────────────────────────────────────────────────────────────────
// Maps every token to standard Tailwind utilities + JIT arbitrary values so the
// classes are always compiled. Custom token names (text-h1, text-paragraph-m)
// depend on scanner timing; built-in sizes and arbitrary values are reliable.
//
// Token → size / lineHeight / letterSpacing
// caption      12px / 18px / 0em
// paragraph-s  14px / 20px / 0em
// paragraph-m  16px / 24px / 0em
// paragraph-l  18px / 28px / 0em
// subtitle     20px / 28px / 0em
// h6           24px / 32px / -0.01em
// h5           28px / 36px / -0.01em
// h4           36px / 44px / -0.01em
// h3           48px / 60px / -0.01em
// h2           60px / 72px / -0.02em
// h1           72px / 80px / -0.02em

export const typographyVariants = cva("font-arimo", {
  variants: {
    variant: {
      [TypographyVariant.Caption]:    "text-xs leading-[18px]",
      [TypographyVariant.ParagraphS]: "text-sm leading-5",
      [TypographyVariant.ParagraphM]: "text-base leading-6",
      [TypographyVariant.ParagraphL]: "text-lg leading-7",
      [TypographyVariant.Subtitle]:   "text-xl leading-7",
      [TypographyVariant.H6]: "text-2xl leading-8 tracking-[-0.01em]",
      [TypographyVariant.H5]: "text-[28px] leading-9 tracking-[-0.01em]",
      [TypographyVariant.H4]: "text-4xl leading-[44px] tracking-[-0.01em]",
      [TypographyVariant.H3]: "text-5xl leading-[60px] tracking-[-0.01em]",
      [TypographyVariant.H2]: "text-6xl leading-[72px] tracking-[-0.02em]",
      [TypographyVariant.H1]: "text-7xl leading-[80px] tracking-[-0.02em]",
    },
    weight: {
      [TypographyWeight.Regular]: "font-normal",
      [TypographyWeight.Medium]: "font-medium",
      [TypographyWeight.SemiBold]: "font-semibold",
      [TypographyWeight.Bold]: "font-bold",
    },
  },
  defaultVariants: {
    variant: TypographyVariant.ParagraphM,
    weight: TypographyWeight.Regular,
  },
});

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TypographyProps extends React.HTMLAttributes<HTMLElement> {
  /** HTML element to render. Defaults to the semantic tag for the variant. */
  as?: React.ElementType;
  variant?: TypographyVariant;
  weight?: TypographyWeight;
  /** Forwarded to the rendered element — used when `as="label"`. */
  htmlFor?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const Typography = React.forwardRef<HTMLElement, TypographyProps>(
  (
    {
      as,
      variant = TypographyVariant.ParagraphM,
      weight = TypographyWeight.Regular,
      className,
      children,
      ...props
    },
    ref,
  ) => {
    const Tag = as ?? VARIANT_TAG[variant];
    return (
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      <Tag ref={ref} className={cn(typographyVariants({ variant, weight }), className)} {...(props as any)}>
        {children}
      </Tag>
    );
  },
);

Typography.displayName = "Typography";
