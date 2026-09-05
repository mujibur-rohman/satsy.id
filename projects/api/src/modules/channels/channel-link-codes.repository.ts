import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  IsNull,
  LessThan,
  MoreThan,
  Repository,
  type EntityManager,
} from 'typeorm';
import type { Channel } from '../../common/types/channel.type.js';
import { ChannelLinkCode } from '../../database/entities/index.js';

@Injectable()
export class ChannelLinkCodesRepository {
  constructor(
    @InjectRepository(ChannelLinkCode)
    private readonly repository: Repository<ChannelLinkCode>,
  ) {}

  /**
   * Issuing a code retires the user's earlier unused ones for that channel.
   * Otherwise a user who reloads the onboarding screen three times leaves three
   * live codes behind, each one a way in.
   */
  async issue(
    userId: string,
    targetChannel: Channel,
    code: string,
    expiresAt: Date,
  ): Promise<ChannelLinkCode> {
    await this.repository.delete({ userId, targetChannel, usedAt: IsNull() });

    return this.repository.save(
      this.repository.create({ code, userId, targetChannel, expiresAt }),
    );
  }

  /**
   * Spends a code, atomically. The `used_at IS NULL AND expires_at > now()`
   * predicate lives in the UPDATE rather than in a read-then-write, so two
   * requests racing on the same code cannot both win.
   *
   * Runs inside the caller's transaction: if linking fails afterwards, the
   * spend rolls back with it and the user can try the same code again.
   */
  async spend(
    manager: EntityManager,
    code: string,
    targetChannel: Channel,
  ): Promise<{ userId: string } | null> {
    // TypeORM hands back `[rows, affectedCount]` for an UPDATE ... RETURNING,
    // not the rows on their own. Reading the outer array as rows makes every
    // code look valid, expired ones included.
    const [rows] = await manager.query<[{ user_id: string }[], number]>(
      `UPDATE channel_link_codes
          SET used_at = now()
        WHERE code = $1
          AND target_channel = $2
          AND used_at IS NULL
          AND expires_at > now()
      RETURNING user_id`,
      [code, targetChannel],
    );

    return rows.length > 0 ? { userId: rows[0].user_id } : null;
  }

  /** Housekeeping for expired codes nobody spent. */
  async purgeExpired(before = new Date()): Promise<number> {
    const result = await this.repository.delete({
      expiresAt: LessThan(before),
    });

    return result.affected ?? 0;
  }

  countLive(userId: string, targetChannel: Channel): Promise<number> {
    return this.repository.count({
      where: {
        userId,
        targetChannel,
        usedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
      },
    });
  }
}
