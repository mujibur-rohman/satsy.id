export interface FileReadRequest {
  bytes: Buffer;
  mimeType: string;
  /** Extension included. A PDF is identified to the model by its name. */
  fileName: string;
}

export interface FileReadResult {
  /** Full transcription/OCR used for search and document questions. */
  extractedText: string;
  /** One short sentence suitable for a file list or acknowledgement. */
  description: string | null;
  /** A short content-based filename stem for generic image uploads. */
  suggestedFilename?: string | null;
  /** A content hint only; intent still comes exclusively from the user. */
  detectedType:
    | 'receipt'
    | 'invoice'
    | 'identity_document'
    | 'contract'
    | 'report'
    | 'form'
    | 'table'
    | 'screenshot'
    | 'photo'
    | 'document'
    | 'other';
}

/**
 * Turns a file into words: a photo, and a PDF the same way
 * (02-arsitektur-teknis.md §3.2 sends both to the model, one as `input_image`
 * and one as `input_file`).
 *
 * What it must not do is decide what the file *means*. Whether a receipt
 * becomes a reminder and a whiteboard becomes a note is the agent's call on
 * the classification rules of F02 §5 — this only reads what is there, and
 * reading it twice as two jobs is how the two halves would drift apart.
 */
export abstract class FileReader {
  abstract get isConfigured(): boolean;

  /** Returns searchable text plus display-only metadata about the file. */
  abstract read(request: FileReadRequest): Promise<FileReadResult>;
}
