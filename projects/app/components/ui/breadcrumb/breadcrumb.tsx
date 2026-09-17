"use client";

import React from "react";

import { cn } from "@/lib/utils";

// ─── Local icon ───────────────────────────────────────────────────────────────
// The exact same left-pointing chevron path as `Pagination`'s and `Stepper`'s
// local `ChevronIcon` (traced from the same Figma "nav-arrow-right" source,
// node `103:3627`) — mirrored via `-scale-x-100` for the separator's
// rightward direction rather than authoring a second asset. Kept as its own
// local copy rather than imported from `pagination-nav-button.tsx`, same
// "each component keeps its own local chevron" convention already
// established by `Dropdown`, `Accordion`, `CheckboxTree`, `Pagination`, and
// `Stepper`.
function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 8 14"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M7 0.75L1 7L7 13.25"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface BreadcrumbItem {
  label: React.ReactNode;
  /** Presence renders a real `<a>`; omit for a non-navigating `<button>`/plain text item. */
  href?: string;
  onClick?: () => void;
  /** Leading icon slot — consumer-supplied, e.g. a home glyph on the first item. */
  icon?: React.ReactNode;
}

export interface BreadcrumbProps extends React.HTMLAttributes<HTMLElement> {
  /** The trail, in order. The last item always renders as the current page (bold, non-interactive, `aria-current="page"`) regardless of whether it has `href`/`onClick`. */
  items: BreadcrumbItem[];
  className?: string;
  id?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────
// Real semantic <nav><ol><li> markup, not a port of Figma's flat <div> row —
// same "real markup over a static Figma structure" call as `RichTextEditor`'s
// `<table>` and `Accordion`'s real header `<button>`.

export const Breadcrumb = React.forwardRef<HTMLElement, BreadcrumbProps>(
  ({ items, className, id, ...props }, ref) => {
    return (
      <nav ref={ref} {...props} id={id} aria-label="Breadcrumb" className={className}>
        <ol className="flex items-center gap-3">
          {items.map((item, index) => {
            const isLast = index === items.length - 1;
            const isFirst = index === 0;

            const contentClasses = cn(
              "flex shrink-0 items-center gap-1.5 whitespace-nowrap text-paragraph-s",
              isLast
                ? "font-semibold text-text-primary"
                : isFirst
                  ? "font-normal text-text-tertiary"
                  : "font-normal text-text-secondary",
            );

            const content = (
              <>
                {item.icon}
                {item.label}
              </>
            );

            return (
              <li key={index} className="flex shrink-0 items-center gap-3">
                {isLast ? (
                  <span aria-current="page" className={contentClasses}>
                    {content}
                  </span>
                ) : item.href ? (
                  <a
                    href={item.href}
                    className={cn(contentClasses, "hover:text-text-primary")}
                  >
                    {content}
                  </a>
                ) : item.onClick ? (
                  <button
                    type="button"
                    onClick={item.onClick}
                    className={cn(contentClasses, "hover:text-text-primary")}
                  >
                    {content}
                  </button>
                ) : (
                  <span className={contentClasses}>{content}</span>
                )}
                {!isLast && (
                  <ChevronIcon className="size-[18px] shrink-0 -scale-x-100 text-icon-500" />
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    );
  },
);

Breadcrumb.displayName = "Breadcrumb";

export default Breadcrumb;
