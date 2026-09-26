import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  IsNull,
  Not,
  Repository,
  type FindOptionsWhere,
  type SelectQueryBuilder,
} from 'typeorm';
import type {
  AttachmentGroup,
  AttachmentSort,
} from './dto/query-attachments.dto.js';
import { Attachment } from '../../database/entities/index.js';
import { ScopedRepository } from '../../database/scoped.repository.js';
import { storageUsedBytes } from '../storage-retention/storage-usage.js';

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
  'yg',
]);

export function fileSearchWords(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/u)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((word) => word && !FILE_SEARCH_STOPWORDS.has(word))
    .slice(0, 10);
}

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
   *
   * `folderId` is three-valued on purpose: absent lists everything the account
   * has, a uuid lists one folder, and the literal `'root'` lists the loose
   * files that belong to no folder — rows from before folders existed, which
   * would otherwise be reachable from nowhere.
   */
  page(
    userId: string,
    query: {
      kind?: AttachmentGroup;
      folderId?: string | 'root';
      search?: string;
      sort?: AttachmentSort;
      limit: number;
      offset: number;
    },
  ): Promise<[Attachment[], number]> {
    const builder = this.scopedQueryBuilder(userId, 'attachment')
      .andWhere('attachment.deletedAt IS NULL')
      .take(query.limit)
      .skip(query.offset);

    applyKind(builder, query.kind);

    if (query.folderId === 'root') {
      builder.andWhere('attachment.folderId IS NULL');
    } else if (query.folderId) {
      builder.andWhere('attachment.folderId = :folderId', {
        folderId: query.folderId,
      });
    }

    if (query.search?.trim()) {
      const term = `%${query.search.trim().replace(/[\\%_]/g, '\\$&')}%`;

      builder.andWhere(
        `(attachment.filename ILIKE :term
          OR attachment.description ILIKE :term
          OR attachment.detectedType ILIKE :term
          OR attachment.sourceCaption ILIKE :term
          OR attachment.extractedText ILIKE :term)`,
        { term },
      );
    }

    if (query.sort === 'largest') {
      builder
        .orderBy('attachment.sizeBytes', 'DESC')
        .addOrderBy('attachment.createdAt', 'DESC');
    } else if (query.sort === 'name') {
      builder.orderBy('lower(attachment.filename)', 'ASC');
    } else {
      builder.orderBy(
        'attachment.createdAt',
        query.sort === 'oldest' ? 'ASC' : 'DESC',
      );
    }

    return builder.getManyAndCount();
  }

  /**
   * What is in the trash, without what merely came along with a trashed
   * folder — the same rule the folder listing follows, for the same reason:
   * restoring a file into a folder that is itself deleted is not a restore.
   */
  trashed(userId: string, limit: number): Promise<Attachment[]> {
    return this.scopedQueryBuilder(userId, 'attachment')
      .withDeleted()
      .leftJoin(
        'folders',
        'folder',
        'folder.id = attachment.folder_id AND folder.user_id = attachment.user_id',
      )
      .andWhere('attachment.deletedAt IS NOT NULL')
      .andWhere(
        '(attachment.folderId IS NULL OR folder.deleted_at IS NULL OR folder.deleted_at <> attachment.deletedAt)',
      )
      .orderBy('attachment.deletedAt', 'DESC')
      .take(limit)
      .getMany();
  }

  /** The owner-free lookup a share link needs; scoping would defeat the point. */
  findByShareToken(token: string): Promise<Attachment | null> {
    return this.repository.findOne({
      where: { shareToken: token } as FindOptionsWhere<Attachment>,
    });
  }

  /**
   * Whether any other live row still points at the same object.
   *
   * Deduplication (F02 §9) means one object can back several rows, so deleting
   * the bytes because one of them went away would break the others. This is
   * the check that keeps a permanent delete from taking somebody's other file
   * with it.
   */
  async sharesStorage(
    userId: string,
    sha256: string,
    exceptId: string,
  ): Promise<boolean> {
    return this.repository
      .createQueryBuilder('attachment')
      .withDeleted()
      .where('attachment.userId = :userId', { userId })
      .andWhere('attachment.sha256 = :sha256', { sha256 })
      .andWhere('attachment.id <> :exceptId', { exceptId })
      .getExists();
  }

  /** Everything filed directly under a folder, live only. */
  inFolder(userId: string, folderId: string): Promise<Attachment[]> {
    return this.find(userId, { where: { folderId } });
  }

  /** Moves several files at once, which is what a drag of a selection is. */
  async moveMany(
    userId: string,
    ids: string[],
    folderId: string | null,
  ): Promise<number> {
    const result = await this.repository
      .createQueryBuilder()
      .update(Attachment)
      .set({ folderId })
      .where('user_id = :userId', { userId })
      .andWhere('deleted_at IS NULL')
      .andWhere('id IN (:...ids)', { ids })
      .execute();

    return result.affected ?? 0;
  }

  /** The row as it is, trashed or not — what a restore and a purge both need. */
  findIncludingTrashed(userId: string, id: string): Promise<Attachment | null> {
    return this.findOne(userId, { id }, { withDeleted: true });
  }

  /** Gone for good. The bytes are the caller's problem; this is only the row. */
  async hardDelete(userId: string, id: string): Promise<void> {
    await this.repository.delete({
      id,
      userId,
    } as FindOptionsWhere<Attachment>);
  }

  /** Search files belonging to the current user. */
  searchFiles(userId: string, query: string): Promise<Attachment[]> {
    const builder = this.scopedQueryBuilder(userId, 'attachment')
      .leftJoin('attachment.sourceMessage', 'sourceMessage')
      .andWhere('attachment.deletedAt IS NULL')
      .andWhere("attachment.mimeType != 'text/uri-list'")
      .andWhere('attachment.storageKey IS NOT NULL')
      .orderBy('attachment.createdAt', 'DESC')
      .take(11);
    const words = fileSearchWords(query);
    words.forEach((word, index) => {
      builder.andWhere(
        `(attachment.filename ILIKE :fileWord${index}
          OR attachment.description ILIKE :fileWord${index}
          OR attachment.detectedType ILIKE :fileWord${index}
          OR attachment.sourceCaption ILIKE :fileWord${index}
          OR attachment.extractedText ILIKE :fileWord${index}
          OR sourceMessage.content ILIKE :fileWord${index})`,
        { [`fileWord${index}`]: `%${word.replace(/[\\%_]/g, '\\$&')}%` },
      );
    });
    return builder.getMany();
  }

  /** Bytes counted against the plan; see `storageUsedBytes`. */
  storageUsedBytes(userId: string): Promise<number> {
    return storageUsedBytes(this.repository, userId);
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

  /** Reuse generated bytes without charging storage twice. */
  findDuplicateByHash(
    userId: string,
    sha256: string,
  ): Promise<Attachment | null> {
    return this.findOne(userId, { sha256, storageKey: Not(IsNull()) });
  }
}

/**
 * The list groups by what a person would call the thing, and the MIME type is
 * what says so — there is no column for "kind" and adding one would be a
 * second source of the same truth.
 *
 * Folders are where a file *lives*; this stays a filter over what it *is*, and
 * the two are now independent: a scanned contract can sit in "Dokumen" while
 * still being an image.
 */
function applyKind(
  builder: SelectQueryBuilder<Attachment>,
  kind: AttachmentGroup | undefined,
): void {
  switch (kind) {
    case 'audio':
      builder.andWhere("attachment.mimeType LIKE 'audio/%'");
      break;
    case 'image':
      builder.andWhere("attachment.mimeType LIKE 'image/%'");
      break;
    case 'link':
      builder.andWhere("attachment.mimeType = 'text/uri-list'");
      break;
    case 'document':
      // Everything that is not one of the other three, so a format satsy
      // refused to read still shows up somewhere.
      builder.andWhere(
        `(attachment.mimeType NOT LIKE 'audio/%'
          AND attachment.mimeType NOT LIKE 'image/%'
          AND attachment.mimeType <> 'text/uri-list')`,
      );
      break;
    default:
      break;
  }
}
