/**
 * Where the bytes of an attachment live. A port, so ingestion can be tested
 * without a bucket and so the store can move without touching anything that
 * uses it — 02-arsitektur-teknis.md picked Cloudflare R2 and the answer today
 * is AWS S3, which is exactly the kind of change this boundary absorbs.
 */
export abstract class ObjectStorage {
  abstract get isConfigured(): boolean;

  /** Overwrites: the key is derived from the content hash, so a repeat is the same file. */
  abstract put(key: string, body: Buffer, contentType: string): Promise<void>;

  abstract get(key: string): Promise<Buffer>;

  abstract remove(key: string): Promise<void>;
}

/**
 * One prefix per account, hashed name inside it.
 *
 * The hash is the filename because the same file sent twice has to land on
 * the same object; the user prefix is what makes a bucket policy or a deletion
 * under UU PDP ([06](../../../docs/06-privasi-keamanan-pdp.md)) a prefix
 * operation instead of a search.
 */
export function attachmentKey(
  userId: string,
  sha256: string,
  extension: string,
): string {
  return `attachments/${userId}/${sha256}${extension}`;
}
