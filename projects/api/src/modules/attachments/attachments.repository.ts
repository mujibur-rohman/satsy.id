import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { Attachment } from '../../database/entities/index.js';
import { ScopedRepository } from '../../database/scoped.repository.js';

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
