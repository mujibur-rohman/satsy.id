import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  And,
  IsNull,
  Like,
  Not,
  Repository,
  type FindOptionsWhere,
} from 'typeorm';
import type {
  AttachmentGroup,
  AttachmentSort,
} from './dto/query-attachments.dto.js';
import { Attachment } from '../../database/entities/index.js';
import { ScopedRepository } from '../../database/scoped.repository.js';

/** Words that describe the retrieval request, not the file being sought. */
const FILE_SEARCH_STOPWORDS = new Set([
  'aku',
  'ambil',
  'berikan',
  'bisa',
  'buat',
  'cari',
  'dari',
  'file',
  'foto',
  'gambar',
  'ini',
  'kirim',
  'kirimin',
  'kirimkan',
  'cariin',
  'carikan',
  'gua',
  'gue',
  'dong',
  'ga',
  'gak',
  'minta',
  'saya',
  'tolong',
  'yang',
]);

@Injectable()
export class AttachmentsRepository extends ScopedRepository<Attachment> {
  constructor(
    @InjectRepository(Attachment) repository: Repository<Attachment>,
  ) {
    super(repository);
  }

  protected override get resourceLabel(): string {
    return 'Lampiran';
  }

  /**
   * A page of the file list (F10 §5).
   *
   * `size_bytes` is a bigint, which arrives as a string — sorting on it in SQL
   * rather than in JavaScript is what keeps "largest first" true across pages
   * instead of only within one.
   */
  page(
    userId: string,
    query: {
      kind?: AttachmentGroup;
      sort?: AttachmentSort;
      limit: number;
      offset: number;
    },
  ): Promise<[Attachment[], number]> {
    return this.findAndCount(userId, {
      where: whereFor(query.kind),
      order:
        query.sort === 'largest'
          ? { sizeBytes: 'DESC', createdAt: 'DESC' }
          : { createdAt: query.sort === 'oldest' ? 'ASC' : 'DESC' },
      take: query.limit,
      skip: query.offset,
    });
  }

  /** Search files belonging to the current user. */
  searchFiles(userId: string, query: string): Promise<Attachment[]> {
    const builder = this.scopedQueryBuilder(userId, 'attachment')
      .leftJoin('attachment.sourceMessage', 'sourceMessage')
      .andWhere('attachment.deletedAt IS NULL')
      .andWhere("attachment.mimeType != 'text/uri-list'")
      .orderBy('attachment.createdAt', 'DESC')
      .take(10);
    const words = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
      .filter((word) => word && !FILE_SEARCH_STOPWORDS.has(word))
      .slice(0, 10);
    words.forEach((word, index) => {
      builder.andWhere(
        `(attachment.filename ILIKE :fileWord${index} OR attachment.extractedText ILIKE :fileWord${index} OR sourceMessage.content ILIKE :fileWord${index})`,
        { [`fileWord${index}`]: `%${word.replace(/[\\%_]/g, '\\$&')}%` },
      );
    });
    return builder.getMany();
  }

  /**
   * What the account is using, in bytes, counted the way it is billed: one
   * object per distinct `sha256`, because F07 §5 promises the same file sent
   * twice does not cost the quota twice. Files that were refused before they
   * were uploaded have no key and take up nothing.
   */
  async storageUsedBytes(userId: string): Promise<number> {
    const [row] = await this.repository.query<{ total: string }[]>(
      `SELECT COALESCE(SUM(size), 0)::bigint AS total
         FROM (
           SELECT MAX(size_bytes) AS size
             FROM attachments
            WHERE user_id = $1
              AND deleted_at IS NULL
              AND storage_key IS NOT NULL
              AND sha256 IS NOT NULL
            GROUP BY sha256
         ) AS distinct_objects`,
      [userId],
    );

    return Number(row?.total ?? 0);
  }

  /** How many objects the account actually has in the bucket. */
  storedFileCount(userId: string): Promise<number> {
    return this.count(userId, { storageKey: Not(IsNull()) });
  }

  /** The largest files first, for the "what can I delete?" answer of F07 §6. */
  largest(userId: string, limit: number): Promise<Attachment[]> {
    return this.find(userId, {
      where: { storageKey: Not(IsNull()) },
      order: { sizeBytes: 'DESC' },
      take: limit,
    });
  }

  /** Everything that arrived with one message, oldest first. */
  forMessage(userId: string, messageId: string): Promise<Attachment[]> {
    return this.find(userId, {
      where: { sourceMessageId: messageId },
      order: { createdAt: 'ASC' },
    });
  }

  /**
   * Hands every unclaimed file from one message to an item.
   *
   * F02 §9 wants the photo of a bill kept with the reminder it produced. The
   * first item created from a message takes them: a second one would be a
   * `create_item` for something else in the same sentence, and guessing which
   * of the two the picture belongs to would be worse than leaving it with the
   * first. Returns how many were adopted.
   */
  async adopt(
    userId: string,
    messageId: string,
    itemId: string,
  ): Promise<number> {
    // Not `ScopedRepository.update`, which raises when nothing matched: most
    // messages carry no file at all, and that is not an error.
    const result = await this.repository.update(
      {
        userId,
        sourceMessageId: messageId,
        itemId: IsNull(),
        deletedAt: IsNull(),
      },
      { itemId },
    );

    return result.affected ?? 0;
  }

  /**
   * The same file, sent before. F02 §9: recognised by hash, so it is neither
   * uploaded nor read a second time.
   */
  findDuplicate(
    userId: string,
    sha256: string,
    excludeMessageId: string,
  ): Promise<Attachment | null> {
    return this.findOne(userId, {
      sha256,
      extractionStatus: 'done',
      sourceMessageId: Not(excludeMessageId),
    });
  }
}

/**
 * The list groups by what a person would call the thing, and the MIME type is
 * what says so — there is no column for "kind" and adding one would be a
 * second source of the same truth.
 */
function whereFor(
  kind: AttachmentGroup | undefined,
): FindOptionsWhere<Attachment> | undefined {
  switch (kind) {
    case 'audio':
      return { mimeType: Like('audio/%') };
    case 'image':
      return { mimeType: Like('image/%') };
    case 'link':
      return { mimeType: 'text/uri-list' };
    case 'document':
      // Everything that is not one of the other three, so a format satsy
      // refused to read still shows up somewhere.
      return {
        mimeType: And(
          Not(Like('audio/%')),
          Not(Like('image/%')),
          Not('text/uri-list'),
        ),
      };
    default:
      return undefined;
  }
}
