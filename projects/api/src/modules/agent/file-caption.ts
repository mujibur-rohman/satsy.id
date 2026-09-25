import { withoutIngestedBlocks } from '../ingest/media.js';

/** A short description sent immediately after a separately uploaded image. */
export function followUpImageCaption(
  text: string,
  history: { role: 'user' | 'assistant'; content: string }[] | undefined,
  previousAt: string | undefined,
  now: Date,
): { caption: string; filename: string; description: string | null } | undefined {
  if (!previousAt || now.getTime() - new Date(previousAt).getTime() > 5 * 60_000) return undefined;
  const last = history?.at(-1);
  const prior = history?.at(-2);
  if (last?.role !== 'assistant' || prior?.role !== 'user' ||
      !/\b(?:file|foto|photo)\b[\s\S]{0,30}\b(?:tersimpan|saved)\b/iu.test(last.content)) return undefined;
  const block = prior.content.match(/<isi-lampiran\b([^>]*)>[\s\S]*?<\/isi-lampiran>/u);
  if (!block || withoutIngestedBlocks(prior.content).trim()) return undefined;
  const attribute = (name: string) => block[1]?.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`, 'u'))?.[1] ?? null;
  const filename = attribute('nama');
  if (!filename || !/\.(?:jpe?g|png|webp|gif)$/iu.test(filename)) return undefined;
  const authored = withoutIngestedBlocks(text).trim();
  const match = authored.match(/^(?:(?:ini|itu)\s+)?(?:foto|gambar|photo|picture)(?:nya|\s+ini|\s+itu)?\s+(.+?)[.!]?$/iu)
    ?? authored.match(/^(?:this|that)\s+is\s+(?:a\s+)?(?:photo|picture)\s+(?:of\s+)?(.+?)[.!]?$/iu);
  const caption = match?.[1]?.trim();
  if (!caption || caption.length > 300 || /\b(?:hapus|delete|remove|ubah|ganti|pindah|move|kirim|send)\b/iu.test(caption)) return undefined;
  return { caption, filename, description: attribute('deskripsi') };
}
