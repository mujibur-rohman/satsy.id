/** Extract a named file from a direct request to send or find that file. */
export function requestedFileName(text: string): string | undefined {
  const separated = text.replace(
    /\b(file|foto|dokumen|berkas)(?=[A-Z0-9_])/gu,
    '$1 ',
  );
  const named = separated.match(
    /^\s*(?:(?:tolong|please)\s+)?(?:kirim(?:in|kan)?|minta|ambil(?:kan)?|unduh|download|cari(?:in|kan)?|send|get)\s+(?:(?:aku|saya|gue|gua|ke\s+aku)\s+)?(?:(?:semua|all)\s+)?(?:file|foto|dokumen|berkas)\s+(.+?)\s*$/iu,
  );
  const direct = named ? undefined : separated.match(
    /^\s*(?:(?:tolong|please)\s+)?(?:kirim(?:in|kan)?|minta|ambil(?:kan)?|unduh|download|cari(?:in|kan)?|send|get)\s+(?:(?:aku|saya|gue|gua|ke\s+aku)\s+)?(?:(?:semua|all)\s+)?(.+?)\s*$/iu,
  );
  const raw = named?.[1] ?? direct?.[1];
  if (!raw) return undefined;
  const name = raw
    .replace(/\s+(?:dong|ya|yah|please|deh)[.!?]*$/iu, '')
    .replace(/\s+(?:saya|aku|gue|gua|ku|milikku|punyaku)$/iu, '')
    .replace(/[.!?]+$/u, '')
    .trim();
  if (direct && !/(?:\b(?:ktp|kk|sim|npwp|paspor|passport|ijazah|akta|sertifikat|kontrak|invoice|struk|cv)\b|\.(?:pdf|docx?|xlsx?|jpe?g|png|webp|txt|zip)$)/iu.test(name)) return undefined;
  return name && name.length <= 200 &&
    !/^(?:ini|itu|tersebut|tadi|yang\s+tadi|ku|saya|aku|gue|gua)$/iu.test(name)
    ? name
    : undefined;
}

/** Compare an exact filename while allowing the user to omit its extension. */
export function matchesRequestedFile(filename: string, requested: string): boolean {
  const actual = filename.toLocaleLowerCase().trim();
  const target = requested.toLocaleLowerCase().trim();
  return actual === target || actual.replace(/\.[^.]+$/u, '') === target;
}
