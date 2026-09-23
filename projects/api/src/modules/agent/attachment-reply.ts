type Persona = 'ringkas' | 'ramah' | 'tegas';

interface AttachmentBlock {
  description: string | null;
  detectedType: string | null;
  filename: string | null;
  text: string;
}

/**
 * A captionless upload has already been stored and read by ingestion. Compose
 * its acknowledgement from that verified block instead of asking the chat
 * model to interpret an empty mutation ledger (`changed: []`).
 */
export function captionlessAttachmentReply(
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
  const description = sentence(block.description);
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
  const offer = offerFor(block, english, casual);

  return [stored, detail, offer].filter(Boolean).join(' ');
}

function attachmentOnlyBlock(input: string): AttachmentBlock | undefined {
  const match = input.match(/^\s*<isi-lampiran\b([^>]*)>([\s\S]*?)<\/isi-lampiran>\s*$/u);
  if (!match) return undefined;

  const attribute = (name: string): string | null => {
    const value = match[1]?.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`, 'u'))?.[1]?.trim();
    return value || null;
  };

  return {
    filename: attribute('nama'),
    detectedType: attribute('jenis'),
    description: attribute('deskripsi'),
    text: match[2]?.trim() ?? '',
  };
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
      ? 'Would you like me to summarize it?'
      : casual
        ? 'Mau gue ringkas isinya?'
        : 'Mau aku ringkas isinya?';
  }
  return english
    ? 'Would you like help with one follow-up action for this file?'
    : casual
      ? 'Mau gue bantu tindak lanjuti file ini?'
      : 'Mau aku bantu tindak lanjuti file ini?';
}
