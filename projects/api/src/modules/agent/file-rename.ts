export interface FileRenameRequest {
  source: string;
  filename: string;
}

/** A direct request to rename a stored file, without changing its contents. */
export function requestedFileRename(text: string): FileRenameRequest | undefined {
  const match = text.trim().match(
    /^(?:(?:tolong|please)\s+)?(?:(?:ubah|ganti)(?:kan)?\s+(?:nama\s+)?(?:file|foto|dokumen|berkas)|rename(?:\s+file)?)\s+(.+?)\s+(?:jadi|menjadi|ke|to|dengan\s+nama)\s+(.+?)\s*$/iu,
  );
  if (!match) return undefined;
  const source = match[1]!.trim().replace(/\s+(?:saya|aku|gue|gua)$/iu, '');
  const filename = match[2]!.trim().replace(/\s+(?:dong|ya|please)[.!?]*$/iu, '').trim();
  if (!source || !filename || source.length > 200 || filename.length > 200) return undefined;
  return { source, filename };
}
