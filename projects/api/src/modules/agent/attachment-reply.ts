import { responseCard, responseField, responseHeading } from './response-heading.js';

type Persona = 'ringkas' | 'ramah' | 'tegas';

interface AttachmentBlock {
  description: string | null;
  detectedType: string | null;
  filename: string | null;
  text: string;
}

/**
 * Ingestion stores an upload before the agent sees its labelled contents.
 * Compose the acknowledgement from that verified block when the upload is
 * captionless or the caption only asks to keep the file. A caption requesting
 * any separate action must continue through normal intent routing.
 */
export function storedAttachmentReply(
  input: string,
  locale: string | null | undefined,
  persona: Persona,
): string | undefined {
  const block = attachmentOnlyBlock(input);
  if (!block) return undefined;

  const english = locale === 'en-US';
  const casual = persona === 'tegas';
  const subject = block.filename?.toLocaleLowerCase().endsWith('.pdf')
    ? 'PDF'
    : block.detectedType === 'photo' || /\.(?:png|jpe?g|webp|heic|heif|gif)$/iu.test(block.filename ?? '')
      ? english
        ? 'Photo'
        : 'Foto'
      : english
        ? 'File'
        : 'File';
  const heading = responseHeading(
    english ? `${subject} saved` : casual ? `${subject} udah tersimpan` : `${subject} tersimpan`,
    block.detectedType === 'audio' ? '🎧' : subject === 'PDF' ? '📄' : '📎',
    persona,
  );
  const filename = block.filename
    ? responseField(english ? 'Name' : 'Nama', block.filename, '📄', persona)
    : undefined;
  const sensitiveIdentity = ['identity_document', 'passport', 'id_card'].includes(
    block.detectedType ?? '',
  );
  if (block.detectedType === 'audio') {
    const question = english ? 'What is this file about?'
      : casual ? 'File ini tentang apa, biar gue bisa bantu nanti?' : 'File ini tentang apa?';
    return `${responseCard(heading, undefined, filename ? [filename] : [])}\n\n${question}`;
  }
  const description = sensitiveIdentity ? undefined : sentence(block.description);
  const total = ['receipt', 'invoice'].includes(block.detectedType ?? '')
    ? receiptTotal(block.text)
    : undefined;
  const detail = [
    description ? responseField(english ? 'About' : 'Isi', description, '📝', persona) : undefined,
    total && !description?.includes(total) ? responseField('Total', total, '💵', persona) : undefined,
  ].filter(Boolean);
  const offer = sensitiveIdentity ? '' : offerFor(block, english, casual);

  return [responseCard(heading, undefined, [filename, ...detail].filter((line): line is string => !!line)), offer]
    .filter(Boolean).join('\n\n');
}

/**
 * A WhatsApp PTT or Telegram voice note (ogg/opus) is the user speaking, so its
 * transcript is handled as the message itself. A named audio file (mp3, m4a)
 * stays a file and gets the stored-file reply.
 */
export function voiceNoteTranscript(input: string): string | undefined {
  const block = attachmentOnlyBlock(input);
  if (!block || block.detectedType !== 'audio' || !/\.(?:ogg|oga|opus)$/iu.test(block.filename ?? '')) return undefined;
  const transcript = block.text.trim();
  return transcript || undefined;
}

export function attachmentOnlyBlock(input: string): AttachmentBlock | undefined {
  const match = input.match(/^\s*([\s\S]*?)\s*<isi-lampiran\b([^>]*)>([\s\S]*?)<\/isi-lampiran>\s*$/u);
  if (!match) return undefined;
  const caption = match[1]?.trim() ?? '';
  if (caption && !storageOnlyCaption(caption)) return undefined;

  const attribute = (name: string): string | null => {
    const value = match[2]?.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`, 'u'))?.[1]?.trim();
    return value || null;
  };

  return {
    filename: attribute('nama'),
    detectedType: attribute('jenis'),
    description: attribute('deskripsi'),
    text: match[3]?.trim() ?? '',
  };
}

function storageOnlyCaption(caption: string): boolean {
  return /^(?:(?:tolong|please)\s+)?(?:(?:simpan|simpen|nyimpen)(?:kan)?|save)\s+(?:(?:file|foto|gambar|dokumen|lampiran)(?:nya)?(?:\s+ini)?|ini|this)(?:\s+(?:dong|ya|yah|aja|saja|please))?[.!]?$/iu.test(caption);
}

function sentence(value: string | null): string | undefined {
  if (!value) return undefined;
  return /[.!?]$/u.test(value) ? value : `${value}.`;
}

export function receiptAmount(text: string): number | undefined {
  // A receipt may place the number below the label after OCR linearizes columns.
  // Require a total/payment label; item prices and discounts are not safe totals.
  const lines = text.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  const amountOn = (line: string): number | undefined => {
    const matches = [...line.matchAll(/(?:Rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{1,9})(?:[.,]00)?\b/giu)];
    const match = matches.at(-1)?.[1];
    if (!match) return undefined;
    const amount = Number(match.replace(/\D/gu, ''));
    return Number.isSafeInteger(amount) && amount > 0 ? amount : undefined;
  };
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (!/^(?:grand\s+total|total(?:\s+(?:bayar|belanja|pembayaran|akhir|paid))?|amount\s+due|jumlah\s+bayar|totalnya)\b/iu.test(lines[i]!)) continue;
    if (/^total\s+(?:disc(?:ount)?|before|bef\.|item|tax|pajak)\b/iu.test(lines[i]!)) continue;
    const inline = amountOn(lines[i]!.replace(/^(?:grand\s+total|total(?:\s+(?:bayar|belanja|pembayaran|akhir|paid))?|amount\s+due|jumlah\s+bayar|totalnya)\b\s*:?/iu, ''));
    if (inline) return inline;
    const next = lines[i + 1] && amountOn(lines[i + 1]!);
    if (next) return next;
    const previous = lines[i - 1] && amountOn(lines[i - 1]!);
    if (previous) return previous;
  }
  return undefined;
}

/** Parse only a user's direct answer to a pending receipt-total question. */
export function receiptAnswerAmount(text: string): number | undefined {
  const match = /^(?:(?:total(?:nya)?|jumlah(?:nya)?|bayar(?:nya)?|nominal(?:nya)?)\s*[:=]?\s*)?(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{1,9})(?:\s*(rb|ribu|k|jt|juta|rupiah))?(?:\s*(?:aja|saja|ya))?[.!]?$/iu.exec(text.trim());
  if (!match) return undefined;
  const number = Number(match[1]!.replace(/\D/gu, ''));
  const unit = match[2]?.toLocaleLowerCase('id-ID');
  const multiplier = ['rb', 'ribu', 'k'].includes(unit ?? '') ? 1000
    : ['jt', 'juta'].includes(unit ?? '') ? 1_000_000 : 1;
  const amount = number * multiplier;
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 2147483647 ? amount : undefined;
}

function receiptTotal(text: string): string | undefined {
  const amount = receiptAmount(text);
  return amount ? `Rp${new Intl.NumberFormat('id-ID').format(amount)}` : undefined;
}

function offerFor(
  block: AttachmentBlock,
  english: boolean,
  casual: boolean,
): string {
  if (block.detectedType === 'receipt') {
    return english
      ? 'Would you like me to record it as an expense?'
      : casual
        ? 'Mau gue catat sebagai pengeluaran?'
        : 'Mau aku catat sebagai pengeluaran?';
  }
  if (block.detectedType === 'invoice') {
    return english
      ? 'Would you like me to create a due-date reminder?'
      : casual
        ? 'Mau gue buatkan pengingat jatuh temponya?'
        : 'Mau aku buatkan pengingat jatuh temponya?';
  }
  if (block.filename?.toLocaleLowerCase().endsWith('.pdf') ||
      ['contract', 'document'].includes(block.detectedType ?? '')) {
    return english
      ? 'You can ask me to find this file later.'
      : casual
        ? 'Nanti bisa minta gue cariin file ini.'
        : 'Nanti kamu bisa minta aku carikan file ini.';
  }
  return english
    ? 'Would you like help with one follow-up action for this file?'
    : casual
      ? 'Mau gue bantu tindak lanjuti file ini?'
      : 'Mau aku bantu tindak lanjuti file ini?';
}
