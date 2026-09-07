export const SUPPORTED_LOCALES = ['id-ID', 'en-US'] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export function supportedLocale(value: string): SupportedLocale {
  return value === 'en-US' ? 'en-US' : 'id-ID';
}

export function isEnglishLocale(value: string | undefined): boolean {
  return supportedLocale(value ?? 'id-ID') === 'en-US';
}
