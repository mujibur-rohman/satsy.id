"use client";

import React from "react";

import { cn } from "@/lib/utils";
import { ProgressBar } from "../progress-bar/progress-bar";

// ─── Enums ────────────────────────────────────────────────────────────────────

/** Figma's own `Variant` axis, kept verbatim — see `Uploader`'s Figma-deviation note for why. */
export const UploaderVariant = {
  Default: "default",
  FileUploading: "file-uploading",
  FeaturedIconUploading: "featured-icon-uploading",
} as const;
export type UploaderVariant = (typeof UploaderVariant)[keyof typeof UploaderVariant];

// ─── Local icons ──────────────────────────────────────────────────────────────
// All three traced from the real downloaded vectors (not hand-approximated) —
// same "verified, not assumed" standard as every other component's icon
// table. Kept local to `uploader.tsx` (not the shared `icons.tsx`) since none
// is reused elsewhere — same convention as `Dropdown`'s local
// `ChevronDownIcon` and `ProgressBar`'s local `ProgressSpinnerIcon`.

/** The `Default` variant's featured-icon glyph — a plain upload arrow. */
function UploadIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 13 17"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M0.835 15.5017L11.835 15.5017M6.335 11.835V0.835M3.12667 4.04333L6.335 0.835L9.54333 4.04333"
        stroke="currentColor"
        strokeWidth="1.67"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The `FeaturedIconUploading` variant's featured-icon glyph — a generic document/page outline. */
function FeaturedPageIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 21 26"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M5.50167 10.1683L14.835 10.1683M5.50167 19.5017H14.835M5.50167 14.835H10.1683M14.835 0.835V4.80167C14.835 5.18827 15.1484 5.50167 15.535 5.50167H19.5017M0.835 1.535V23.4683C0.835 23.8549 1.1484 24.1683 1.535 24.1683H18.8017C19.1883 24.1683 19.5017 23.8549 19.5017 23.4683V5.20828C19.5017 5.02263 19.4279 4.84458 19.2966 4.71331L15.6234 1.04003C15.4921 0.90875 15.314 0.835 15.1284 0.835H1.535C1.1484 0.835 0.835 1.1484 0.835 1.535Z"
        stroke="currentColor"
        strokeWidth="1.67"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * The `FileUploading` variant's file-shaped icon — a page outline with a
 * folded top-right corner ("Ermark") and a centered extension badge. Two
 * fills (`icon-200` page stroke, `icon-300` fold) plus the badge text are
 * baked into one glyph rather than three separately-composed pieces, since
 * they only ever appear together.
 */
function FileIcon({
  extension,
  className,
}: {
  extension: string;
  className?: string;
}) {
  return (
    <div className={cn("relative size-12 shrink-0", className)}>
      <div className="absolute inset-y-0 inset-x-[10%]">
        <svg
          className="absolute inset-0 size-full text-icon-200"
          viewBox="0 0 38.4 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M4.7998 0.5H22.5928L37.9004 15.8066V43.2002C37.9003 45.5749 35.9744 47.5 33.5996 47.5H4.7998C2.42513 47.4999 0.500105 45.5749 0.5 43.2002V4.7998C0.500103 2.49916 2.307 0.620841 4.5791 0.505859L4.7998 0.5Z"
            fill="white"
            stroke="currentColor"
          />
        </svg>
        <svg
          className="absolute right-0 top-0 h-[32.5%] w-[40.62%] text-icon-300"
          viewBox="0 0 15.6 15.6"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M0 9.6V0L15.6 15.6H6C2.68629 15.6 0 12.9137 0 9.6Z"
            fill="currentColor"
          />
        </svg>
      </div>
      <div className="absolute left-[calc(50%-9px)] top-[calc(50%+7.5px)] flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-xxxs bg-icon-200 px-0.5 py-px">
        <p className="whitespace-nowrap text-[10px] font-semibold leading-[11px] text-text-secondary">
          .{extension}
        </p>
      </div>
    </div>
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface UploaderProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: UploaderVariant;
  /** `Default` variant only. */
  label?: React.ReactNode;
  /** `Default` variant only. */
  hint?: React.ReactNode;
  /** `FileUploading` variant only — badge text, e.g. `"FIG"` renders as `.FIG`. */
  fileExtension?: string;
  /** Percent complete, 0–100. Forwarded to the composed `ProgressBar`. Uploading variants only. */
  progress?: number;
  /** Uploading variants only — defaults to `"Uploading..."`. */
  progressLabel?: React.ReactNode;
  /** Uploading variants only, e.g. `"178MB of 445MB"`. */
  progressHint?: React.ReactNode;
  /**
   * Fires with the picked/dropped files. `Default` variant only — not a
   * Figma-modeled prop, the minimum real behavior a dropzone needs (same
   * "real interactivity over a static Figma prop" call as `Dropdown`'s
   * outside-click/Escape handling).
   */
  onFilesSelected?: (files: FileList) => void;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const Uploader = React.forwardRef<HTMLDivElement, UploaderProps>(
  (
    {
      variant = UploaderVariant.Default,
      label = "Drag & drop or choose files to upload",
      hint = "Max file size 1MB",
      fileExtension = "FILE",
      progress = 0,
      progressLabel = "Uploading...",
      progressHint,
      onFilesSelected,
      accept,
      multiple,
      disabled = false,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    const isDefault = variant === UploaderVariant.Default;
    const isFileUploading = variant === UploaderVariant.FileUploading;
    const isFeaturedIconUploading =
      variant === UploaderVariant.FeaturedIconUploading;
    const isUploading = isFileUploading || isFeaturedIconUploading;

    const [isDragging, setIsDragging] = React.useState(false);
    const inputRef = React.useRef<HTMLInputElement>(null);
    const rootProps = props as React.HTMLAttributes<HTMLDivElement>;

    const openPicker = () => {
      if (!disabled) inputRef.current?.click();
    };

    return (
      <div
        ref={ref}
        {...props}
        id={id}
        role={isDefault ? "button" : undefined}
        tabIndex={isDefault && !disabled ? 0 : undefined}
        aria-disabled={isDefault ? disabled : undefined}
        onClick={
          isDefault
            ? (event) => {
                rootProps.onClick?.(event);
                openPicker();
              }
            : undefined
        }
        onKeyDown={
          isDefault
            ? (event) => {
                rootProps.onKeyDown?.(event);
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  openPicker();
                }
              }
            : undefined
        }
        onDragOver={
          isDefault && !disabled
            ? (event) => {
                rootProps.onDragOver?.(event);
                event.preventDefault();
                setIsDragging(true);
              }
            : undefined
        }
        onDragLeave={
          isDefault && !disabled
            ? (event) => {
                rootProps.onDragLeave?.(event);
                setIsDragging(false);
              }
            : undefined
        }
        onDrop={
          isDefault && !disabled
            ? (event) => {
                rootProps.onDrop?.(event);
                event.preventDefault();
                setIsDragging(false);
                if (event.dataTransfer.files.length) {
                  onFilesSelected?.(event.dataTransfer.files);
                }
              }
            : undefined
        }
        className={cn(
          "flex w-full flex-col items-center gap-3.5 rounded-xl border border-border-200 bg-bg-0 px-8 py-6",
          isDefault && !disabled && "cursor-pointer",
          isDragging && "border-primary-500 bg-bg-primary-a10",
          disabled && "cursor-not-allowed opacity-50",
          className,
        )}
      >
        {isDefault && (
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            accept={accept}
            multiple={multiple}
            disabled={disabled}
            onChange={(event) => {
              if (event.target.files?.length) {
                onFilesSelected?.(event.target.files);
              }
              event.target.value = "";
            }}
          />
        )}

        {(isDefault || isFeaturedIconUploading) && (
          <div
            className={cn(
              "relative shrink-0 rounded-full",
              isFeaturedIconUploading
                ? "size-12 border border-border-200"
                : "size-10 overflow-hidden bg-gradient-to-b from-bg-50 to-bg-100 shadow-[0px_0px_0px_2px_#ffffff,0px_0px_0px_3px_#f2f4f7]",
            )}
          >
            {isDefault ? (
              <UploadIcon className="absolute inset-0 m-auto size-[13px] text-icon-700" />
            ) : (
              <FeaturedPageIcon className="absolute inset-0 m-auto size-5 text-icon-800" />
            )}
          </div>
        )}

        {isDefault && (label || hint) && (
          <div className="flex w-full flex-col items-center gap-1 text-center">
            {label && (
              <p className="w-full text-paragraph-m font-medium text-text-secondary">
                {label}
              </p>
            )}
            {hint && (
              <p className="w-full text-caption text-text-secondary">{hint}</p>
            )}
          </div>
        )}

        {isFileUploading && <FileIcon extension={fileExtension} />}

        {isUploading && (
          <ProgressBar
            value={progress}
            label={progressLabel}
            hint={progressHint}
            className="w-full"
          />
        )}
      </div>
    );
  },
);

Uploader.displayName = "Uploader";

export default Uploader;
