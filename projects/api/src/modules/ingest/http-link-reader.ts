import { Injectable, Logger } from '@nestjs/common';
import { lookup } from 'node:dns/promises';
import { LinkReader, type LinkPreview } from './link-reader.js';
import { isPrivateAddress } from './links.js';

/** A page that has not answered in this long is not worth making the user wait for. */
const TIMEOUT_MS = 5000;

/** Enough for any `<head>`. The rest of a page is not what is being read here. */
const MAX_BYTES = 512 * 1024;

const MAX_REDIRECTS = 3;

const TITLE_LIMIT = 200;
const DESCRIPTION_LIMIT = 400;

/**
 * Reads the title and description of a link over HTTP.
 *
 * Every limit here exists because the URL came from a chat message, which is
 * to say from anybody: the address is checked against the private ranges
 * before each request *and* after each redirect, the body is capped while it
 * streams rather than after, and a slow host is abandoned rather than waited
 * for. `links.ts` explains what the address check is defending.
 *
 * What it deliberately does not do is render JavaScript. A page that needs a
 * browser to state its own title gets the treatment F02 §11 asks for: keep the
 * URL, keep going.
 */
@Injectable()
export class HttpLinkReader extends LinkReader {
  private readonly logger = new Logger(HttpLinkReader.name);

  async read(url: string): Promise<LinkPreview | null> {
    try {
      const response = await this.fetchSafely(url);

      if (!response) return null;

      const type = response.headers.get('content-type') ?? '';

      if (!type.includes('text/html') && !type.includes('text/plain')) {
        // A PDF or an image behind a link. Its type is all that can be said
        // without downloading it, and that is not worth a second guess here.
        return { url, title: hostOf(url) };
      }

      const html = await readCapped(response);

      return {
        url,
        title:
          firstOf(html, [
            /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/iu,
            /<title[^>]*>([\s\S]*?)<\/title>/iu,
          ])?.slice(0, TITLE_LIMIT) ?? hostOf(url),
        description: firstOf(html, [
          /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/iu,
          /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/iu,
        ])?.slice(0, DESCRIPTION_LIMIT),
      };
    } catch (error) {
      this.logger.debug(`Could not read ${url}: ${String(error)}`);

      return null;
    }
  }

  /** Follows redirects by hand, so every hop is checked, not just the first. */
  private async fetchSafely(target: string): Promise<Response | null> {
    let current = target;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const url = new URL(current);

      if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

      const addresses = await lookup(url.hostname, { all: true });

      if (
        addresses.length === 0 ||
        addresses.some((address) => isPrivateAddress(address.address))
      ) {
        this.logger.warn(
          `Refused ${url.hostname}: resolves inside the network`,
        );

        return null;
      }

      const response = await fetch(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          // Honest about what this is. A site that would rather not be read by
          // a bot can say so, and F02 §11 says to accept that answer.
          'user-agent': 'satsy-linkbot/1.0 (+https://satsy.id)',
          accept: 'text/html,text/plain;q=0.9',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');

        if (!location) return null;

        current = new URL(location, url).toString();
        continue;
      }

      return response.ok ? response : null;
    }

    return null;
  }
}

/** Reads at most `MAX_BYTES`, and stops the transfer rather than draining it. */
async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();

  if (!reader) return '';

  const decoder = new TextDecoder();
  let text = '';
  let size = 0;

  try {
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read();

      if (done) break;

      size += value.byteLength;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  return text;
}

function firstOf(html: string, patterns: RegExp[]): string | undefined {
  for (const pattern of patterns) {
    const found = pattern.exec(html)?.[1];

    if (found?.trim())
      return decodeEntities(found).replace(/\s+/gu, ' ').trim();
  }

  return undefined;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntities(text: string): string {
  return text.replaceAll(
    /&(#\d+|#x[\da-f]+|\w+);/giu,
    (whole, code: string) => {
      if (code.startsWith('#x') || code.startsWith('#X')) {
        return String.fromCodePoint(Number.parseInt(code.slice(2), 16));
      }

      if (code.startsWith('#')) {
        return String.fromCodePoint(Number.parseInt(code.slice(1), 10));
      }

      return ENTITIES[code.toLowerCase()] ?? whole;
    },
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
