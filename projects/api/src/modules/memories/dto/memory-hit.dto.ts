import type { MemoryKind } from '../../../database/entities/index.js';
import type { HybridHit } from '../memories.repository.js';

export class MemoryHitDto {
  id: string;
  content: string;
  summary: string | null;
  kind: MemoryKind;
  importance: number;
  tags: string[];
  /** Set when the memory is what a file said, so the result can name it. */
  sourceAttachmentId: string | null;
  sourceItemId: string | null;
  createdAt: string;
  /** Fused rank from both halves of the search. Only meaningful relative to the others. */
  score: number;
}

export class MemorySearchDto {
  query: string;
  hits: MemoryHitDto[];
}

export function toMemoryHitDto(hit: HybridHit): MemoryHitDto {
  return {
    id: hit.id,
    content: hit.content,
    summary: hit.summary,
    kind: hit.kind as MemoryKind,
    importance: hit.importance,
    tags: hit.tags ?? [],
    sourceAttachmentId: hit.sourceAttachmentId ?? null,
    sourceItemId: hit.sourceItemId ?? null,
    createdAt: new Date(hit.createdAt).toISOString(),
    score: Number(hit.score),
  };
}
