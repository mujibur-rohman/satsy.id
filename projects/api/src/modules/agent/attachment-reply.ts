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
    : block.detectedType === 'photo'
      ? english
        ? 'Photo'
        : 'Foto'
      : english
        ? 'File'
        : 'File';
  const stored = english
    ? `${subject} saved.`
    : casual
      ? `${subject} udah tersimpan.`
      : `${subject} sudah tersimpan.`;
  const sensitiveIdentity = ['identity_document', 'passport', 'id_card'].includes(
    block.detectedType ?? '',
  );
  if (block.detectedType === 'audio') {
    return english
      ? `File ${block.filename ?? 'audio'} saved. What is this file about?`
      : casual
        ? `File ${block.filename ?? 'audio'} udah tersimpan. File ini tentang apa?`
        : `File ${block.filename ?? 'audio'} sudah tersimpan. File ini tentang apa?`;
  }
  const description = sensitiveIdentity ? undefined : sentence(block.description);
  const total = ['receipt', 'invoice'].includes(block.detectedType ?? '')
    ? receiptTotal(block.text)
    : undefined;
  const detail = [
    description,
    total && !description?.includes(total)
      ? english
        ? `Total: ${total}.`
        : `Totalnya ${total}.`
      : undefined,
  ].filter(Boolean).join(' ');
  const offer = sensitiveIdentity ? '' : offerFor(block, english, casual);

  return [stored, detail, offer].filter(Boolean).join(' ');
}

function attachmentOnlyBlock(input: string): AttachmentBlock | undefined {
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

function receiptTotal(text: string): string | undefined {
  const raw = text.match(/(?:^|\n)\s*total\s*:?\s*(?:rp\.?\s*)?([\d.,]+)/iu)?.[1];
  if (!raw) return undefined;
  const digits = raw.replace(/\D/gu, '');
  if (!digits) return undefined;
  const amount = Number(digits);
  if (!Number.isSafeInteger(amount)) return undefined;
  return `Rp${new Intl.NumberFormat('id-ID').format(amount)}`;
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
