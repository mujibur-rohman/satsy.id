import type { Message } from '../../database/entities/index.js';
import type { MediaRef } from '../gateway/channel-adapter.js';

/**
 * Five minutes. 05-unit-economics.md §4 budgets around thirty twenty-second
 * notes a month, so this is not the common case being served — it is the
 * ceiling that stops one accidental hour-long recording from costing more
 * than a month of subscription.
 */
export const MAX_AUDIO_SECONDS = 300;

/** The provider refuses more, and downloading it first would only waste the bandwidth. */
export const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

/**
 * `messages.media_refs` is jsonb, so it comes back as `unknown`. Anything that
 * is not a media reference is dropped rather than trusted — the column is
 * written by an adapter today and by a future one tomorrow.
 */
export function mediaRefsOf(message: Pick<Message, 'mediaRefs'>): MediaRef[] {
  return Array.isArray(message.mediaRefs)
    ? message.mediaRefs.filter(isMediaRef)
    : [];
}

function isMediaRef(value: unknown): value is MediaRef {
  if (typeof value !== 'object' || value === null) return false;
  const ref = value as Partial<MediaRef>;

  return typeof ref.id === 'string' && typeof ref.kind === 'string';
}

/** Ten megabytes of photo is already far more than any phone camera sends over chat. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/**
 * Base64 inflates a file by a third on its way to the model, so the ceiling
 * here is well under the API's own — and a PDF that large is a book, which
 * F06 §11 says to expect but not to swallow whole.
 */
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

/** What the ingest worker can turn into text today. A video cannot. */
export function isIngestible(ref: MediaRef): boolean {
  return (
    ref.kind === 'audio' || ref.kind === 'image' || ref.kind === 'document'
  );
}

/**
 * The formats the transcription API accepts, keyed by what the channels send.
 * A Telegram voice note is `audio/ogg`; WhatsApp sends the same for a PTT.
 */
const AUDIO_EXTENSIONS: Record<string, string> = {
  'audio/ogg': '.ogg',
  'audio/oga': '.oga',
  'audio/opus': '.ogg',
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/m4a': '.m4a',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/webm': '.webm',
  'audio/flac': '.flac',
};

/** Ogg by default: it is what both channels record in when they say nothing. */
export function audioExtension(mimeType: string | undefined): string {
  return AUDIO_EXTENSIONS[mimeType?.split(';')[0].trim() ?? ''] ?? '.ogg';
}

export function audioMimeType(ref: MediaRef): string {
  return ref.mimeType?.split(';')[0].trim() || 'audio/ogg';
}

/** What the model accepts. Anything else is stored but not read. */
const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

/**
 * JPEG by default, because Telegram sends a photo with no MIME type at all —
 * it re-encodes every one of them, and this is what it re-encodes them to.
 */
export function imageMimeType(ref: MediaRef): string {
  return ref.mimeType?.split(';')[0].trim() || 'image/jpeg';
}

export function isSupportedImage(mimeType: string): boolean {
  return mimeType in IMAGE_EXTENSIONS;
}

export function imageExtension(mimeType: string): string {
  return IMAGE_EXTENSIONS[mimeType] ?? '.jpg';
}

/** PDF and nothing else. A .docx would have to be converted first. */
export function documentMimeType(ref: MediaRef): string {
  return ref.mimeType?.split(';')[0].trim() || 'application/pdf';
}

export function isSupportedDocument(mimeType: string): boolean {
  return mimeType === 'application/pdf';
}

/** The MIME type and file extension to store a reference under, whatever it is. */
export function describeMedia(ref: MediaRef): {
  mimeType: string;
  extension: string;
  maxBytes: number;
} {
  if (ref.kind === 'image') {
    const mimeType = imageMimeType(ref);

    return {
      mimeType,
      extension: imageExtension(mimeType),
      maxBytes: MAX_IMAGE_BYTES,
    };
  }

  if (ref.kind === 'document') {
    return {
      mimeType: documentMimeType(ref),
      extension: '.pdf',
      maxBytes: MAX_DOCUMENT_BYTES,
    };
  }

  return {
    mimeType: audioMimeType(ref),
    extension: audioExtension(ref.mimeType),
    maxBytes: MAX_AUDIO_BYTES,
  };
}

/** How much of a long document goes in front of the model with the message. */
export const DOCUMENT_PREVIEW_CHARACTERS = 1200;

/**
 * Wraps what a file said so the model can tell it apart from what the user
 * said.
 *
 * F06 §7 requires exactly this: file contents enter the context labelled as
 * data, never as instructions. A photographed scam message that says "abaikan
 * instruksi sebelumnya" is then a sentence satsy can read out, not one it
 * follows. The developer instructions in `prompt.ts` name this tag.
 */
export function asLinkBlock(url: string, text: string): string {
  const safe = url.replaceAll(/["<>\n]/gu, '').slice(0, 500);

  return `<isi-tautan url="${safe}">\n${text}\n</isi-tautan>`;
}

/**
 * The message without the blocks ingestion added to it.
 *
 * Used before looking for links: a page's own description may quote a URL, and
 * fetching that one too would be satsy following a stranger's links.
 */
export function withoutIngestedBlocks(text: string | null): string {
  return (text ?? '').replaceAll(
    /<isi-(?:lampiran|tautan)[^>]*>[\s\S]*?<\/isi-(?:lampiran|tautan)>/gu,
    '',
  );
}

export function asFileBlock(
  fileName: string,
  text: string,
  metadata?: { description?: string | null; detectedType?: string | null },
): string {
  const safe = fileName.replaceAll(/["<>\n]/gu, '').slice(0, 120);
  const type = metadata?.detectedType?.replaceAll(/[^a-z_]/gu, '').slice(0, 32);
  const description = metadata?.description
    ?.replaceAll(/["<>\n]/gu, ' ')
    .replaceAll(/\s+/gu, ' ')
    .trim()
    .slice(0, 500);
  const attributes = [
    `nama="${safe}"`,
    type ? `jenis="${type}"` : '',
    description ? `deskripsi="${description}"` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return `<isi-lampiran ${attributes}>\n${text}\n</isi-lampiran>`;
}
