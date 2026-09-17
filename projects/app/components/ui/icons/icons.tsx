import { cn } from "@/lib/utils";

interface InfoCircleIconProps {
  className?: string;
}

export function InfoCircleIcon({ className }: InfoCircleIconProps) {
  return (
    <svg
      className={cn("size-4 shrink-0", className)}
      viewBox="0 0 14.5833 14.5833"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M7.29167 6.95833V10.2917M7.29167 4.29833L7.29833 4.29093M13.9583 7.29167C13.9583 10.9736 10.9736 13.9583 7.29167 13.9583C3.60977 13.9583 0.625 10.9736 0.625 7.29167C0.625 3.60977 3.60977 0.625 7.29167 0.625C10.9736 0.625 13.9583 3.60977 13.9583 7.29167Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface CheckboxIconProps {
  className?: string;
}

/** Checkmark — traced from the Figma "Checkbox - Base Component" check vector. */
export function CheckboxCheckIcon({ className }: CheckboxIconProps) {
  return (
    <svg
      className={cn("size-3 shrink-0", className)}
      viewBox="0 0 12 12"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M2.5 6.25L4.75 8.5L9.5 3.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Dash — traced from the Figma "Checkbox - Base Component" indeterminate "minus" vector. */
export function CheckboxIndeterminateIcon({ className }: CheckboxIconProps) {
  return (
    <svg
      className={cn("size-3 shrink-0", className)}
      viewBox="0 0 12 12"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M2.5 6H9.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
