export const STORAGE_RETENTION_DAYS = 7;
export const STORAGE_FINAL_WARNING_DAYS = 1;

export function storagePurgeDate(now = new Date()): Date {
  return new Date(now.getTime() + STORAGE_RETENTION_DAYS * 86_400_000);
}
