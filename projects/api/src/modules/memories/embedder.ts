/**
 * Turns text into a vector. A port, so the hybrid search can be tested with
 * deterministic vectors instead of a paid round trip on every run.
 */
export abstract class Embedder {
  abstract embed(text: string): Promise<number[]>;
  abstract get isConfigured(): boolean;
}

/** pgvector's own text form: `[0.1,0.2,...]`. */
export function toVectorLiteral(embedding: number[]): string {
  return `[${embedding.join(',')}]`;
}
