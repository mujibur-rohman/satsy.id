/**
 * F06 §6: roughly 500 tokens a chunk with 50 tokens of overlap.
 *
 * Counted in characters, because a token count would mean shipping a
 * tokeniser to get a number that is only ever compared to a rule of thumb.
 * Indonesian runs about four characters to the token, so 2000 and 200 are
 * those two figures.
 */
export const CHUNK_CHARACTERS = 2000;
export const CHUNK_OVERLAP = 200;

/** Longer than this and a document is not being read, it is being harvested. */
export const MAX_CHUNKS = 40;

/**
 * Splits text for embedding, preferring to break where the writing already
 * breaks: a paragraph, then a sentence, then — only if there is nothing else —
 * mid-word. The overlap is what keeps a sentence that straddles the boundary
 * findable from either side.
 */
export function chunk(
  text: string,
  size = CHUNK_CHARACTERS,
  overlap = CHUNK_OVERLAP,
): string[] {
  const clean = text.trim();

  if (clean.length <= size) return clean ? [clean] : [];

  const chunks: string[] = [];
  let start = 0;

  while (start < clean.length && chunks.length < MAX_CHUNKS) {
    const end = Math.min(start + size, clean.length);
    const piece = clean.slice(start, end);
    const cut = end === clean.length ? piece.length : breakPoint(piece);

    chunks.push(piece.slice(0, cut).trim());

    if (end === clean.length) break;

    // Never go backwards: a chunk shorter than the overlap would loop forever.
    start += Math.max(cut - overlap, 1);
  }

  return chunks.filter(Boolean);
}

/** The last paragraph or sentence break in the back third of a piece. */
function breakPoint(piece: string): number {
  const floor = Math.floor(piece.length * 0.6);

  for (const pattern of [/\n\s*\n/gu, /(?<=[.!?])\s/gu, /\n/gu]) {
    let found = -1;

    for (const match of piece.matchAll(pattern)) {
      if (match.index !== undefined && match.index >= floor) {
        found = match.index + match[0].length;
        break;
      }
    }

    if (found > 0) return found;
  }

  return piece.length;
}
