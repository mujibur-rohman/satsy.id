import { isIP } from 'node:net';

/** Two per message. Someone pasting ten links is not asking satsy to read ten pages. */
export const MAX_LINKS = 2;

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"')\]]+/giu;

/**
 * The links in a message, deduplicated and in the order they were written.
 *
 * Trailing punctuation is trimmed because people end sentences after a URL,
 * and "https://satsy.id." is not a hostname anybody meant.
 */
export function findLinks(text: string | null | undefined): string[] {
  if (!text) return [];

  const found = new Set<string>();

  for (const match of text.matchAll(URL_PATTERN)) {
    const trimmed = match[0].replace(/[.,;:!?]+$/u, '');

    try {
      const url = new URL(trimmed);

      if (url.protocol === 'http:' || url.protocol === 'https:') {
        found.add(url.toString());
      }
    } catch {
      // Not a URL after all. Nothing to do about it, and nothing to say.
    }

    if (found.size >= MAX_LINKS) break;
  }

  return [...found];
}

/** A pasted URL with no words from the user yet. */
export function onlyLink(text: string | null | undefined): string | undefined {
  const input = text?.trim().replace(/[.,;:!?]+$/u, '');
  if (!input) return undefined;
  const links = findLinks(input);
  if (links.length !== 1) return undefined;
  try {
    return new URL(input).toString() === links[0] ? links[0] : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Whether an address belongs to the network satsy itself is on.
 *
 * This is the whole of the SSRF defence and it is worth stating plainly: the
 * server fetches URLs that arrived from a chat message, so without this a
 * stranger could ask it to read `http://169.254.169.254/` — the cloud metadata
 * service — and satsy would helpfully quote the credentials back.
 *
 * The check is on the resolved address, not the hostname, because a name any
 * attacker controls can point anywhere.
 */
export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);

  if (version === 4) return isPrivateV4(address);
  if (version === 6) return isPrivateV6(address);

  // Not an address at all. Refuse rather than guess.
  return true;
}

function isPrivateV4(address: string): boolean {
  const [a, b] = address.split('.').map(Number);

  return (
    a === 0 || // this network
    a === 10 || // private
    a === 127 || // loopback
    (a === 169 && b === 254) || // link-local, and the metadata service
    (a === 172 && b >= 16 && b <= 31) || // private
    (a === 192 && b === 168) || // private
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 192 && b === 0) || // IETF protocol assignments
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    a >= 224 // multicast and reserved, up to broadcast
  );
}

function isPrivateV6(address: string): boolean {
  const plain = address.toLowerCase().split('%')[0];

  // `::ffff:10.0.0.1` is an IPv4 address wearing an IPv6 hat.
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/u.exec(plain);

  if (mapped) return isPrivateV4(mapped[1]);

  return (
    plain === '::' ||
    plain === '::1' ||
    plain.startsWith('fc') || // unique local
    plain.startsWith('fd') ||
    plain.startsWith('fe8') || // link-local
    plain.startsWith('fe9') ||
    plain.startsWith('fea') ||
    plain.startsWith('feb') ||
    plain.startsWith('ff') // multicast
  );
}
