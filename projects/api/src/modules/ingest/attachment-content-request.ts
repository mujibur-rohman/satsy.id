import type { Message } from '../../database/entities/index.js';
import { mediaRefsOf, withoutIngestedBlocks } from './media.js';

/** A caption asking us to inspect a newly sent file, rather than keep it. */
export function isAttachmentContentRequest(
  message: Pick<Message, 'content' | 'mediaRefs'>,
): boolean {
  if (
    !mediaRefsOf(message).some(
      (ref) => ref.kind === 'image' || ref.kind === 'document',
    )
  ) {
    return false;
  }

  const caption = withoutIngestedBlocks(message.content).trim().toLowerCase();
  if (!caption) return false;

  return [
    /\b(?:isi(?:nya)?|content|contains?|tertera|tertulis)\b.*\b(?:apa|what|jelas(?:kan)?|explain)\b/u,
    /\b(?:apa|what)\b.*\b(?:isi(?:nya)?|content|contains?|tertera|tertulis)\b/u,
    /\b(?:lihat|liat|baca|cek|periksa|ringkas|rangkum|jelaskan|analisis|scan|read|check|summari[sz]e|analy[sz]e|describe)\b/u,
    /\b(?:kapan|when|berapa|what(?:'s| is)?)\b.*\b(?:berakhir\w*|habis|kedaluwarsa|expired?|expiry|expire|jatuh tempo|total|jumlah|tanggal|date)\b/u,
    /\b(?:tanggal|date|masa berlaku|jatuh tempo|expiry|expiration)\b.*\b(?:berapa|kapan|what|when)\b/u,
    /\b(?:berakhir|expired?|kedaluwarsa)\w*\s+(?:kapan|when)\b/u,
  ].some((pattern) => pattern.test(caption));
}
