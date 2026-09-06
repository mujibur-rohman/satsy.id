export const INGEST_JOB = 'ingest.media';

/** One job per message, so a retry and a second look collapse into one. */
export const ingestJobId = (messageId: string) => `ingest-${messageId}`;

export interface IngestJob {
  userId: string;
  messageId: string;
}
