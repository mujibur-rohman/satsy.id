import { NotFoundException } from '@nestjs/common';
import {
  IsNull,
  type DeepPartial,
  type FindManyOptions,
  type FindOneOptions,
  type FindOptionsWhere,
  type ObjectLiteral,
  type Repository,
  type SelectQueryBuilder,
} from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity.js';
import { transactionManager } from './transaction-context.js';
import { API_ERRORS } from '../common/copy/api-errors.copy.js';

/** Every table except `users` itself belongs to exactly one account. */
export interface UserOwned extends ObjectLiteral {
  userId: string;
}

/**
 * The one place ownership is enforced.
 *
 * Every method takes the owner as its first argument, so there is no way to
 * read or write a row without saying whose it is — the rule cannot be
 * forgotten in a service, because the API does not offer a way to skip it.
 * 02-arsitektur-teknis.md §3.5 puts item ownership among the rules that must
 * live in exactly one place; this is that place.
 *
 * Two behaviours are deliberate and should not be "fixed":
 *
 * 1. **Another account's row is reported as missing, never as forbidden.**
 *    A 403 would confirm the row exists, which is a slow way of listing other
 *    people's items. Everything that does not belong to the caller is a 404.
 * 2. **Soft-deleted rows are invisible to writes as well as reads.** TypeORM
 *    filters `deleted_at IS NULL` on reads by itself, but `update` and
 *    `delete` take raw criteria and would happily hit a deleted row — so the
 *    criteria built here add the check.
 */
export abstract class ScopedRepository<T extends UserOwned> {
  protected constructor(private readonly baseRepository: Repository<T>) {}

  protected get repository(): Repository<T> {
    return (
      transactionManager()?.getRepository<T>(this.baseRepository.target) ??
      this.baseRepository
    );
  }

  /**
   * What this resource is called when a person is told it is missing.
   * Subclasses override it; the entity name is only a fallback.
   */
  protected get resourceLabel(): string {
    return this.repository.metadata.name;
  }

  private get softDeleteColumn(): string | undefined {
    return this.repository.metadata.deleteDateColumn?.propertyName;
  }

  /**
   * Pins `user_id` onto every branch of the criteria. Each element of an OR
   * array is scoped separately: a single unscoped branch would return
   * everybody's rows, and it is the kind of mistake that reads as correct.
   */
  private scope(
    userId: string,
    where?: FindOptionsWhere<T> | FindOptionsWhere<T>[],
  ): FindOptionsWhere<T>[] {
    const clauses =
      where === undefined ? [{}] : Array.isArray(where) ? where : [where];

    return clauses.map(
      (clause) => ({ ...clause, userId }) as FindOptionsWhere<T>,
    );
  }

  /** Criteria for `update` / `softDelete` / `restore`, which get no automatic soft-delete filter. */
  private writeScope(
    userId: string,
    where: FindOptionsWhere<T>,
    includeDeleted = false,
  ): FindOptionsWhere<T> {
    const column = this.softDeleteColumn;
    const alive = column && !includeDeleted ? { [column]: IsNull() } : {};

    return { ...where, ...alive, userId } as FindOptionsWhere<T>;
  }

  find(userId: string, options: FindManyOptions<T> = {}): Promise<T[]> {
    return this.repository.find({
      ...options,
      where: this.scope(userId, options.where),
    });
  }

  findAndCount(
    userId: string,
    options: FindManyOptions<T> = {},
  ): Promise<[T[], number]> {
    return this.repository.findAndCount({
      ...options,
      where: this.scope(userId, options.where),
    });
  }

  findOne(
    userId: string,
    where: FindOptionsWhere<T> | FindOptionsWhere<T>[],
    options: Omit<FindOneOptions<T>, 'where'> = {},
  ): Promise<T | null> {
    return this.repository.findOne({
      ...options,
      where: this.scope(userId, where),
    });
  }

  /** Throws `NotFoundException` when the row is missing, deleted, or somebody else's. */
  async findOneOrFail(
    userId: string,
    where: FindOptionsWhere<T> | FindOptionsWhere<T>[],
    options: Omit<FindOneOptions<T>, 'where'> = {},
  ): Promise<T> {
    const found = await this.findOne(userId, where, options);

    if (!found) {
      throw new NotFoundException(API_ERRORS.notFound(this.resourceLabel));
    }

    return found;
  }

  count(
    userId: string,
    where?: FindOptionsWhere<T> | FindOptionsWhere<T>[],
  ): Promise<number> {
    return this.repository.count({ where: this.scope(userId, where) });
  }

  exists(
    userId: string,
    where?: FindOptionsWhere<T> | FindOptionsWhere<T>[],
  ): Promise<boolean> {
    return this.repository.exists({ where: this.scope(userId, where) });
  }

  /** `userId` in `data` is ignored: the argument wins, always. */
  create(userId: string, data: DeepPartial<Omit<T, 'userId'>>): Promise<T> {
    const entity = this.repository.create({
      ...data,
      userId,
    } as DeepPartial<T>);

    return this.repository.save(entity);
  }

  async update(
    userId: string,
    where: FindOptionsWhere<T>,
    patch: QueryDeepPartialEntity<T>,
  ): Promise<void> {
    const result = await this.repository.update(
      this.writeScope(userId, where),
      patch,
    );

    if (!result.affected) {
      throw new NotFoundException(API_ERRORS.notFound(this.resourceLabel));
    }
  }

  /** Save an already-owned entity after a service has validated its identity. */
  saveOwned(userId: string, entity: T): Promise<T> {
    if (entity.userId !== userId) {
      throw new NotFoundException(API_ERRORS.notFound(this.resourceLabel));
    }
    return this.repository.save(entity);
  }

  async softDelete(userId: string, where: FindOptionsWhere<T>): Promise<void> {
    const result = await this.repository.softDelete(
      this.writeScope(userId, where),
    );

    if (!result.affected) {
      throw new NotFoundException(API_ERRORS.notFound(this.resourceLabel));
    }
  }

  /**
   * Undo of `softDelete`. Users delete things by chat message and there is no
   * undo button there, so 03-model-data.md makes `deleted_at` the safety net —
   * which is only a safety net if something can walk it back.
   */
  async restore(userId: string, where: FindOptionsWhere<T>): Promise<void> {
    const result = await this.repository.restore(
      this.writeScope(userId, where, true),
    );

    if (!result.affected) {
      throw new NotFoundException(API_ERRORS.notFound(this.resourceLabel));
    }
  }

  /**
   * Escape hatch for queries the find options cannot express — hybrid search,
   * aggregates, anything with a join condition. Already scoped, and it stays
   * scoped as long as callers add `andWhere`, never `where`.
   */
  scopedQueryBuilder(userId: string, alias: string): SelectQueryBuilder<T> {
    return this.repository
      .createQueryBuilder(alias)
      .where(`${alias}.userId = :scopedUserId`, { scopedUserId: userId });
  }
}
