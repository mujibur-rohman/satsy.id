export interface FileMoveRequest {
  source: string;
  folder: string;
}

/** A request to relocate a saved file without changing its filename. */
export function requestedFileMove(text: string): FileMoveRequest | undefined {
  const match = text.trim().match(
    /^(?:(?:tolong|please)\s+)?(?:pindah(?:kan)?|move|taruh|masukkan)\s+(?:(?:file|foto|dokumen|berkas)\s+)?(.+?)\s+(?:ke|to|into|di)\s+(?:folder|direktori)\s+(.+?)\s*$/iu,
  );
  if (!match) return undefined;
  const source = match[1]!.trim().replace(/\s+(?:saya|aku|gue|gua)$/iu, '');
  const folder = match[2]!.trim().replace(/\s+(?:dong|ya|please)[.!?]*$/iu, '').trim();
  if (!source || !folder || source.length > 200 || folder.length > 200) return undefined;
  return { source, folder };
}
