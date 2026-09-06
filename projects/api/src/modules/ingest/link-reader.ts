export interface LinkPreview {
  url: string;
  title: string;
  description?: string;
}

/**
 * Fetches what a page says about itself. A port, because the alternative in a
 * test is a network call to somebody else's server.
 *
 * Returns null when the page cannot be read at all — F02 §11 is explicit that
 * a site which blocks crawlers must not fail the capture, so the caller keeps
 * the URL and carries on.
 */
export abstract class LinkReader {
  abstract read(url: string): Promise<LinkPreview | null>;
}
