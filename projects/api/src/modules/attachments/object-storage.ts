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

  /** Browser uploads bytes to this short-lived URL without proxying through the API. */
  abstract signedPutUrl(
    key: string,
    contentType: string,
    sizeBytes: number,
    ttlSeconds: number,
  ): Promise<{ url: string; headers: Record<string, string> }>;

  /** A multipart session allows the browser to pause and continue at a part boundary. */
  createMultipart(_key: string, _contentType: string): Promise<string> {
    throw new Error('Multipart upload is unavailable');
  }
  signedPartUrl(
    _key: string,
    _uploadId: string,
    _partNumber: number,
    _ttlSeconds: number,
  ): Promise<string> {
    throw new Error('Multipart upload is unavailable');
  }
  completeMultipart(_key: string, _uploadId: string): Promise<void> {
    throw new Error('Multipart upload is unavailable');
  }
  abortMultipart(_key: string, _uploadId: string): Promise<void> {
    throw new Error('Multipart upload is unavailable');
  }

  abstract stat(
    key: string,
  ): Promise<{ sizeBytes: number; contentType: string | null } | null>;

  /** Promote a temporary browser upload without sending bytes through the API. */
  abstract copy(sourceKey: string, destinationKey: string): Promise<void>;

  /**
   * A URL the browser can fetch directly, valid for `ttlSeconds`.
   *
   * Streaming files through the API instead would put a 10 MB PDF on the same
   * event loop that answers everything else, and the object stays private
   * either way — which is the whole reason the bucket is not public.
   */
  abstract signedUrl(
    key: string,
    ttlSeconds: number,
    downloadName?: string,
  ): Promise<string>;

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
