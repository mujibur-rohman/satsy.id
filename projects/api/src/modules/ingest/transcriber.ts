export interface TranscriptionRequest {
  audio: Buffer;
  /** Extension included: the provider identifies the format from it. */
  fileName: string;
  mimeType: string;
  /**
   * ISO-639-1, told rather than detected. 02-arsitektur-teknis.md §3.2 makes
   * Indonesian with English code switching the case that decides this feature,
   * and naming the language is what keeps a sentence like "besok meeting sama
   * klien" from being transcribed as English.
   */
  language: string;
}

/**
 * Speech to text. A port, so ingestion can be tested without paying for a
 * round trip, and so `faster-whisper` on our own hardware can replace the API
 * when the STT line of 05-unit-economics.md §4 is measured for real.
 */
export abstract class Transcriber {
  abstract get isConfigured(): boolean;

  /** Returns the transcript, which may legitimately be empty for silence. */
  abstract transcribe(request: TranscriptionRequest): Promise<string>;
}
