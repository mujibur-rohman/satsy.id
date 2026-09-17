"use client";

import { cva, type VariantProps } from "class-variance-authority";
import React from "react";

import { cn } from "@/lib/utils";
import { ButtonVariant } from "../button/button";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const AlternativeButtonColor = {
  Amber: "amber",
  Base: "base",
  Blue: "blue",
  Cyan: "cyan",
  Emerald: "emerald",
  Error: "error",
  Fuchsia: "fuchsia",
  Green: "green",
  Indigo: "indigo",
  Info: "info",
  Lime: "lime",
  Neutral: "neutral",
  Orange: "orange",
  Pink: "pink",
  Primary: "primary",
  Purple: "purple",
  Rose: "rose",
  Sky: "sky",
  Stone: "stone",
  Success: "success",
  Teal: "teal",
  Violet: "violet",
  Warning: "warning",
  Yellow: "yellow",
  Zinc: "zinc",
} as const;
export type AlternativeButtonColor = (typeof AlternativeButtonColor)[keyof typeof AlternativeButtonColor];

const alternativeButtonVariants = cva(
  [
    "inline-flex items-center justify-center shrink-0",
    "h-11 w-11 p-0",
    "rounded-md",
    "transition-colors duration-150 ease-in-out",
    "focus-visible:outline-none",
    "disabled:pointer-events-none",
    "cursor-pointer",
  ],
  {
    variants: {
      // ── Visual style (reuses Button's variant vocabulary) ───────────────────
      variant: {
        [ButtonVariant.Filled]:
          "border border-transparent shadow-button " +
          "disabled:bg-bg-disabled disabled:border-bg-disabled disabled:text-text-disabled",
        [ButtonVariant.Light]:
          "border border-transparent shadow-button " +
          "disabled:bg-bg-disabled disabled:border-bg-disabled disabled:text-text-disabled",
        [ButtonVariant.Outlined]:
          "border bg-transparent shadow-button " +
          "disabled:bg-transparent disabled:border-bg-disabled disabled:text-text-disabled",
        [ButtonVariant.Text]:
          "border border-transparent " +
          "disabled:bg-bg-disabled disabled:border-transparent disabled:text-text-disabled",
      },

      // ── Color intent — every family in the Colors token collection ─────────
      color: {
        [AlternativeButtonColor.Amber]: "",
        [AlternativeButtonColor.Base]: "",
        [AlternativeButtonColor.Blue]: "",
        [AlternativeButtonColor.Cyan]: "",
        [AlternativeButtonColor.Emerald]: "",
        [AlternativeButtonColor.Error]: "",
        [AlternativeButtonColor.Fuchsia]: "",
        [AlternativeButtonColor.Green]: "",
        [AlternativeButtonColor.Indigo]: "",
        [AlternativeButtonColor.Info]: "",
        [AlternativeButtonColor.Lime]: "",
        [AlternativeButtonColor.Neutral]: "",
        [AlternativeButtonColor.Orange]: "",
        [AlternativeButtonColor.Pink]: "",
        [AlternativeButtonColor.Primary]: "",
        [AlternativeButtonColor.Purple]: "",
        [AlternativeButtonColor.Rose]: "",
        [AlternativeButtonColor.Sky]: "",
        [AlternativeButtonColor.Stone]: "",
        [AlternativeButtonColor.Success]: "",
        [AlternativeButtonColor.Teal]: "",
        [AlternativeButtonColor.Violet]: "",
        [AlternativeButtonColor.Warning]: "",
        [AlternativeButtonColor.Yellow]: "",
        [AlternativeButtonColor.Zinc]: "",
      },
    },

    // ── Compound variants: color × variant ───────────────────────────────
    compoundVariants: [
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Amber,
        className:
          "bg-amber-500 text-white border-amber-500 " +
          "hover:bg-amber-600 hover:border-amber-600 " +
          "active:bg-amber-700 active:border-amber-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Amber,
        className:
          "bg-amber-500/10 text-amber-500 " +
          "hover:bg-amber-500/15 active:bg-amber-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Amber,
        className:
          "border-amber-500 text-amber-500 " +
          "hover:border-amber-600 hover:text-amber-600 hover:bg-amber-500/10 " +
          "active:text-amber-600 active:bg-amber-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Amber,
        className:
          "text-amber-500 hover:bg-amber-500/10 active:bg-amber-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Base,
        className:
          "bg-base-500 text-white border-base-500 " +
          "hover:bg-base-600 hover:border-base-600 " +
          "active:bg-base-700 active:border-base-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Base,
        className:
          "bg-base-500/10 text-base-500 " +
          "hover:bg-base-500/15 active:bg-base-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Base,
        className:
          "border-base-500 text-base-500 " +
          "hover:border-base-600 hover:text-base-600 hover:bg-base-500/10 " +
          "active:text-base-600 active:bg-base-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Base,
        className:
          "text-base-500 hover:bg-base-500/10 active:bg-base-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Blue,
        className:
          "bg-blue-500 text-white border-blue-500 " +
          "hover:bg-blue-600 hover:border-blue-600 " +
          "active:bg-blue-700 active:border-blue-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Blue,
        className:
          "bg-blue-500/10 text-blue-500 " +
          "hover:bg-blue-500/15 active:bg-blue-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Blue,
        className:
          "border-blue-500 text-blue-500 " +
          "hover:border-blue-600 hover:text-blue-600 hover:bg-blue-500/10 " +
          "active:text-blue-600 active:bg-blue-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Blue,
        className:
          "text-blue-500 hover:bg-blue-500/10 active:bg-blue-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Cyan,
        className:
          "bg-cyan-500 text-white border-cyan-500 " +
          "hover:bg-cyan-600 hover:border-cyan-600 " +
          "active:bg-cyan-700 active:border-cyan-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Cyan,
        className:
          "bg-cyan-500/10 text-cyan-500 " +
          "hover:bg-cyan-500/15 active:bg-cyan-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Cyan,
        className:
          "border-cyan-500 text-cyan-500 " +
          "hover:border-cyan-600 hover:text-cyan-600 hover:bg-cyan-500/10 " +
          "active:text-cyan-600 active:bg-cyan-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Cyan,
        className:
          "text-cyan-500 hover:bg-cyan-500/10 active:bg-cyan-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Emerald,
        className:
          "bg-emerald-500 text-white border-emerald-500 " +
          "hover:bg-emerald-600 hover:border-emerald-600 " +
          "active:bg-emerald-700 active:border-emerald-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Emerald,
        className:
          "bg-emerald-500/10 text-emerald-500 " +
          "hover:bg-emerald-500/15 active:bg-emerald-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Emerald,
        className:
          "border-emerald-500 text-emerald-500 " +
          "hover:border-emerald-600 hover:text-emerald-600 hover:bg-emerald-500/10 " +
          "active:text-emerald-600 active:bg-emerald-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Emerald,
        className:
          "text-emerald-500 hover:bg-emerald-500/10 active:bg-emerald-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Error,
        className:
          "bg-error-500 text-white border-error-500 " +
          "hover:bg-error-600 hover:border-error-600 " +
          "active:bg-error-700 active:border-error-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Error,
        className:
          "bg-error-500/10 text-error-500 " +
          "hover:bg-error-500/15 active:bg-error-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Error,
        className:
          "border-error-500 text-error-500 " +
          "hover:border-error-600 hover:text-error-600 hover:bg-error-500/10 " +
          "active:text-error-600 active:bg-error-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Error,
        className:
          "text-error-500 hover:bg-error-500/10 active:bg-error-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Fuchsia,
        className:
          "bg-fuchsia-500 text-white border-fuchsia-500 " +
          "hover:bg-fuchsia-600 hover:border-fuchsia-600 " +
          "active:bg-fuchsia-700 active:border-fuchsia-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Fuchsia,
        className:
          "bg-fuchsia-500/10 text-fuchsia-500 " +
          "hover:bg-fuchsia-500/15 active:bg-fuchsia-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Fuchsia,
        className:
          "border-fuchsia-500 text-fuchsia-500 " +
          "hover:border-fuchsia-600 hover:text-fuchsia-600 hover:bg-fuchsia-500/10 " +
          "active:text-fuchsia-600 active:bg-fuchsia-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Fuchsia,
        className:
          "text-fuchsia-500 hover:bg-fuchsia-500/10 active:bg-fuchsia-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Green,
        className:
          "bg-green-500 text-white border-green-500 " +
          "hover:bg-green-600 hover:border-green-600 " +
          "active:bg-green-700 active:border-green-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Green,
        className:
          "bg-green-500/10 text-green-500 " +
          "hover:bg-green-500/15 active:bg-green-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Green,
        className:
          "border-green-500 text-green-500 " +
          "hover:border-green-600 hover:text-green-600 hover:bg-green-500/10 " +
          "active:text-green-600 active:bg-green-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Green,
        className:
          "text-green-500 hover:bg-green-500/10 active:bg-green-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Indigo,
        className:
          "bg-indigo-500 text-white border-indigo-500 " +
          "hover:bg-indigo-600 hover:border-indigo-600 " +
          "active:bg-indigo-700 active:border-indigo-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Indigo,
        className:
          "bg-indigo-500/10 text-indigo-500 " +
          "hover:bg-indigo-500/15 active:bg-indigo-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Indigo,
        className:
          "border-indigo-500 text-indigo-500 " +
          "hover:border-indigo-600 hover:text-indigo-600 hover:bg-indigo-500/10 " +
          "active:text-indigo-600 active:bg-indigo-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Indigo,
        className:
          "text-indigo-500 hover:bg-indigo-500/10 active:bg-indigo-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Info,
        className:
          "bg-info-500 text-white border-info-500 " +
          "hover:bg-info-600 hover:border-info-600 " +
          "active:bg-info-700 active:border-info-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Info,
        className:
          "bg-info-500/10 text-info-500 " +
          "hover:bg-info-500/15 active:bg-info-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Info,
        className:
          "border-info-500 text-info-500 " +
          "hover:border-info-600 hover:text-info-600 hover:bg-info-500/10 " +
          "active:text-info-600 active:bg-info-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Info,
        className:
          "text-info-500 hover:bg-info-500/10 active:bg-info-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Lime,
        className:
          "bg-lime-500 text-white border-lime-500 " +
          "hover:bg-lime-600 hover:border-lime-600 " +
          "active:bg-lime-700 active:border-lime-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Lime,
        className:
          "bg-lime-500/10 text-lime-500 " +
          "hover:bg-lime-500/15 active:bg-lime-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Lime,
        className:
          "border-lime-500 text-lime-500 " +
          "hover:border-lime-600 hover:text-lime-600 hover:bg-lime-500/10 " +
          "active:text-lime-600 active:bg-lime-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Lime,
        className:
          "text-lime-500 hover:bg-lime-500/10 active:bg-lime-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Neutral,
        className:
          "bg-neutral-500 text-white border-neutral-500 " +
          "hover:bg-neutral-600 hover:border-neutral-600 " +
          "active:bg-neutral-700 active:border-neutral-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Neutral,
        className:
          "bg-neutral-500/10 text-neutral-500 " +
          "hover:bg-neutral-500/15 active:bg-neutral-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Neutral,
        className:
          "border-neutral-500 text-neutral-500 " +
          "hover:border-neutral-600 hover:text-neutral-600 hover:bg-neutral-500/10 " +
          "active:text-neutral-600 active:bg-neutral-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Neutral,
        className:
          "text-neutral-500 hover:bg-neutral-500/10 active:bg-neutral-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Orange,
        className:
          "bg-orange-500 text-white border-orange-500 " +
          "hover:bg-orange-600 hover:border-orange-600 " +
          "active:bg-orange-700 active:border-orange-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Orange,
        className:
          "bg-orange-500/10 text-orange-500 " +
          "hover:bg-orange-500/15 active:bg-orange-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Orange,
        className:
          "border-orange-500 text-orange-500 " +
          "hover:border-orange-600 hover:text-orange-600 hover:bg-orange-500/10 " +
          "active:text-orange-600 active:bg-orange-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Orange,
        className:
          "text-orange-500 hover:bg-orange-500/10 active:bg-orange-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Pink,
        className:
          "bg-pink-500 text-white border-pink-500 " +
          "hover:bg-pink-600 hover:border-pink-600 " +
          "active:bg-pink-700 active:border-pink-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Pink,
        className:
          "bg-pink-500/10 text-pink-500 " +
          "hover:bg-pink-500/15 active:bg-pink-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Pink,
        className:
          "border-pink-500 text-pink-500 " +
          "hover:border-pink-600 hover:text-pink-600 hover:bg-pink-500/10 " +
          "active:text-pink-600 active:bg-pink-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Pink,
        className:
          "text-pink-500 hover:bg-pink-500/10 active:bg-pink-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Primary,
        className:
          "bg-primary-500 text-white border-primary-500 " +
          "hover:bg-primary-600 hover:border-primary-600 " +
          "active:bg-primary-700 active:border-primary-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Primary,
        className:
          "bg-primary-500/10 text-primary-500 " +
          "hover:bg-primary-500/15 active:bg-primary-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Primary,
        className:
          "border-primary-500 text-primary-500 " +
          "hover:border-primary-600 hover:text-primary-600 hover:bg-primary-500/10 " +
          "active:text-primary-600 active:bg-primary-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Primary,
        className:
          "text-primary-500 hover:bg-primary-500/10 active:bg-primary-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Purple,
        className:
          "bg-purple-500 text-white border-purple-500 " +
          "hover:bg-purple-600 hover:border-purple-600 " +
          "active:bg-purple-700 active:border-purple-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Purple,
        className:
          "bg-purple-500/10 text-purple-500 " +
          "hover:bg-purple-500/15 active:bg-purple-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Purple,
        className:
          "border-purple-500 text-purple-500 " +
          "hover:border-purple-600 hover:text-purple-600 hover:bg-purple-500/10 " +
          "active:text-purple-600 active:bg-purple-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Purple,
        className:
          "text-purple-500 hover:bg-purple-500/10 active:bg-purple-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Rose,
        className:
          "bg-rose-500 text-white border-rose-500 " +
          "hover:bg-rose-600 hover:border-rose-600 " +
          "active:bg-rose-700 active:border-rose-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Rose,
        className:
          "bg-rose-500/10 text-rose-500 " +
          "hover:bg-rose-500/15 active:bg-rose-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Rose,
        className:
          "border-rose-500 text-rose-500 " +
          "hover:border-rose-600 hover:text-rose-600 hover:bg-rose-500/10 " +
          "active:text-rose-600 active:bg-rose-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Rose,
        className:
          "text-rose-500 hover:bg-rose-500/10 active:bg-rose-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Sky,
        className:
          "bg-sky-500 text-white border-sky-500 " +
          "hover:bg-sky-600 hover:border-sky-600 " +
          "active:bg-sky-700 active:border-sky-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Sky,
        className:
          "bg-sky-500/10 text-sky-500 " +
          "hover:bg-sky-500/15 active:bg-sky-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Sky,
        className:
          "border-sky-500 text-sky-500 " +
          "hover:border-sky-600 hover:text-sky-600 hover:bg-sky-500/10 " +
          "active:text-sky-600 active:bg-sky-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Sky,
        className:
          "text-sky-500 hover:bg-sky-500/10 active:bg-sky-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Stone,
        className:
          "bg-stone-500 text-white border-stone-500 " +
          "hover:bg-stone-600 hover:border-stone-600 " +
          "active:bg-stone-700 active:border-stone-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Stone,
        className:
          "bg-stone-500/10 text-stone-500 " +
          "hover:bg-stone-500/15 active:bg-stone-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Stone,
        className:
          "border-stone-500 text-stone-500 " +
          "hover:border-stone-600 hover:text-stone-600 hover:bg-stone-500/10 " +
          "active:text-stone-600 active:bg-stone-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Stone,
        className:
          "text-stone-500 hover:bg-stone-500/10 active:bg-stone-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Success,
        className:
          "bg-success-500 text-white border-success-500 " +
          "hover:bg-success-600 hover:border-success-600 " +
          "active:bg-success-700 active:border-success-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Success,
        className:
          "bg-success-500/10 text-success-500 " +
          "hover:bg-success-500/15 active:bg-success-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Success,
        className:
          "border-success-500 text-success-500 " +
          "hover:border-success-600 hover:text-success-600 hover:bg-success-500/10 " +
          "active:text-success-600 active:bg-success-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Success,
        className:
          "text-success-500 hover:bg-success-500/10 active:bg-success-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Teal,
        className:
          "bg-teal-500 text-white border-teal-500 " +
          "hover:bg-teal-600 hover:border-teal-600 " +
          "active:bg-teal-700 active:border-teal-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Teal,
        className:
          "bg-teal-500/10 text-teal-500 " +
          "hover:bg-teal-500/15 active:bg-teal-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Teal,
        className:
          "border-teal-500 text-teal-500 " +
          "hover:border-teal-600 hover:text-teal-600 hover:bg-teal-500/10 " +
          "active:text-teal-600 active:bg-teal-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Teal,
        className:
          "text-teal-500 hover:bg-teal-500/10 active:bg-teal-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Violet,
        className:
          "bg-violet-500 text-white border-violet-500 " +
          "hover:bg-violet-600 hover:border-violet-600 " +
          "active:bg-violet-700 active:border-violet-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Violet,
        className:
          "bg-violet-500/10 text-violet-500 " +
          "hover:bg-violet-500/15 active:bg-violet-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Violet,
        className:
          "border-violet-500 text-violet-500 " +
          "hover:border-violet-600 hover:text-violet-600 hover:bg-violet-500/10 " +
          "active:text-violet-600 active:bg-violet-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Violet,
        className:
          "text-violet-500 hover:bg-violet-500/10 active:bg-violet-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Warning,
        className:
          "bg-warning-500 text-white border-warning-500 " +
          "hover:bg-warning-600 hover:border-warning-600 " +
          "active:bg-warning-700 active:border-warning-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Warning,
        className:
          "bg-warning-500/10 text-warning-500 " +
          "hover:bg-warning-500/15 active:bg-warning-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Warning,
        className:
          "border-warning-500 text-warning-500 " +
          "hover:border-warning-600 hover:text-warning-600 hover:bg-warning-500/10 " +
          "active:text-warning-600 active:bg-warning-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Warning,
        className:
          "text-warning-500 hover:bg-warning-500/10 active:bg-warning-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Yellow,
        className:
          "bg-yellow-500 text-white border-yellow-500 " +
          "hover:bg-yellow-600 hover:border-yellow-600 " +
          "active:bg-yellow-700 active:border-yellow-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Yellow,
        className:
          "bg-yellow-500/10 text-yellow-500 " +
          "hover:bg-yellow-500/15 active:bg-yellow-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Yellow,
        className:
          "border-yellow-500 text-yellow-500 " +
          "hover:border-yellow-600 hover:text-yellow-600 hover:bg-yellow-500/10 " +
          "active:text-yellow-600 active:bg-yellow-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Yellow,
        className:
          "text-yellow-500 hover:bg-yellow-500/10 active:bg-yellow-500/15",
      },
      {
        variant: ButtonVariant.Filled,
        color: AlternativeButtonColor.Zinc,
        className:
          "bg-zinc-500 text-white border-zinc-500 " +
          "hover:bg-zinc-600 hover:border-zinc-600 " +
          "active:bg-zinc-700 active:border-zinc-700",
      },
      {
        variant: ButtonVariant.Light,
        color: AlternativeButtonColor.Zinc,
        className:
          "bg-zinc-500/10 text-zinc-500 " +
          "hover:bg-zinc-500/15 active:bg-zinc-500/20",
      },
      {
        variant: ButtonVariant.Outlined,
        color: AlternativeButtonColor.Zinc,
        className:
          "border-zinc-500 text-zinc-500 " +
          "hover:border-zinc-600 hover:text-zinc-600 hover:bg-zinc-500/10 " +
          "active:text-zinc-600 active:bg-zinc-500/15",
      },
      {
        variant: ButtonVariant.Text,
        color: AlternativeButtonColor.Zinc,
        className:
          "text-zinc-500 hover:bg-zinc-500/10 active:bg-zinc-500/15",
      },
    ],
    defaultVariants: {
      variant: ButtonVariant.Filled,
      color: AlternativeButtonColor.Primary,
    },
  },
);

// ─── Types ────────────────────────────────────────────────────────────────────
type AlternativeButtonVariantProps = VariantProps<typeof alternativeButtonVariants>;

export interface AlternativeButtonProps
  extends
    Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "color">,
    AlternativeButtonVariantProps {
  /** Icon rendered inside the button. This component is icon-only — always pass an `aria-label`. */
  icon: React.ReactNode;
}

// ─── Component ────────────────────────────────────────────────────────────────
export const AlternativeButton = React.forwardRef<HTMLButtonElement, AlternativeButtonProps>(
  ({ className, variant, color, icon, disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled}
        className={cn(alternativeButtonVariants({ variant, color }), className)}
        {...props}
      >
        {icon}
      </button>
    );
  },
);

AlternativeButton.displayName = "AlternativeButton";

export { alternativeButtonVariants };
export default AlternativeButton;
