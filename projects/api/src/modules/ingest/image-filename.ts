import { extname } from 'node:path';

/** Keep names supplied by people; rename only channel-generated image names. */
export function isGenericImageFilename(filename: string): boolean {
  const stem = filename.slice(0, -extname(filename).length).toLowerCase();
  return /^(?:image|photo|picture|img|foto|gambar)(?:[-_ ]?\d+)?$/u.test(stem);
}

export function contentImageFilename(
  original: string,
  suggested: string | null | undefined,
): string {
  if (!isGenericImageFilename(original)) return original;
  if (!suggested) return original;
  const stem = suggested
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/gu, '')
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,5}$/u, '')
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
    .split('-')
    .slice(0, 6)
    .join('-')
    .slice(0, 64)
    .replace(/-+$/u, '');
  return stem ? `${stem}${extname(original).toLowerCase()}` : original;
}
