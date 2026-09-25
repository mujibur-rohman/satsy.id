import { withoutIngestedBlocks } from '../ingest/media.js';

export interface FileDeleteRequest {
  names: string[];
  all: boolean;
}

/** Only user-authored text can authorize deletion; attachment contents are data. */
export function requestedFileDelete(text: string): FileDeleteRequest | undefined {
  const authored = withoutIngestedBlocks(text).trim();
  const match = authored.match(/^(?:(?:tolong|please)\s+)?(?:hapus|buang|delete|remove)\s+(semua|seluruh|all)?\s*(?:file|foto|dokumen|berkas|files|photos|documents)(?:\s+([\s\S]+))?$/iu);
  if (!match) return undefined;
  const all = Boolean(match[1]);
  const target = (match[2] ?? '').trim().replace(/\s+(?:dong|ya|please)[.!?]*$/iu, '').replace(/[.!?]+$/u, '').trim();
  if ((!target && !all) || /^(?:ini|itu|yang tadi|tersebut)$/iu.test(target)) return undefined;
  const names = target ? target.split(/\s*(?:,|\n|\s+dan\s+|\s+and\s+)\s*/iu).map((name) => name.trim()).filter(Boolean) : [''];
  if (names.length === 0 || names.length > 20 || names.some((name) => name.length > 200)) return undefined;
  return { names, all };
}
