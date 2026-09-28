import type { ConfigService } from '@nestjs/config';
import type { DataSource } from 'typeorm';
import { User } from '../../database/entities/index.js';
import type { ObjectStorage } from '../attachments/object-storage.js';
import type { DeliveryService } from '../delivery/delivery.service.js';
import type { MailQueue } from '../mail/mail-queue.service.js';
import { storagePurgeDate } from './storage-retention.policy.js';
import { StorageRetentionService } from './storage-retention.service.js';

const config = {
  getOrThrow: () => ({ webAppUrl: 'https://satsy.id' }),
} as unknown as ConfigService;

const mailQueue = () =>
  ({ enqueueOnce: vi.fn().mockResolvedValue(true) }) as unknown as MailQueue;

const MB = 1024 ** 2;

/** Answers `storageUsedBytes` with each size in turn, the last one repeating. */
const usedBytes = (...sizes: number[]) => {
  const query = vi.fn();
  for (const size of sizes)
    query.mockResolvedValueOnce([{ total: String(size) }]);
  return query.mockResolvedValue([{ total: String(sizes.at(-1)) }]);
};

/** The update chain `purgeUser` uses, recording which object each call cleared. */
const attachmentUpdates = () => {
  const cleared: string[] = [];
  const execute = vi.fn();
  const builder = {
    update: () => builder,
    set: () => builder,
    where: (_sql: string, params: { storageKey: string }) => {
      cleared.push(params.storageKey);
      return builder;
    },
    execute,
  };
  return { cleared, createQueryBuilder: () => builder };
};

describe('StorageRetentionService', () => {
  it('sets the purge deadline seven days ahead', () => {
    const now = new Date('2026-09-10T00:00:00.000Z');

    expect(storagePurgeDate(now).toISOString()).toBe(
      '2026-09-17T00:00:00.000Z',
    );
  });

  it('downgrades an expired plan over 50 MB and starts a seven-day warning window', async () => {
    const now = new Date('2026-09-10T00:00:00.000Z');
    const user = {
      id: 'user-1',
      plan: 'pro',
      planExpiresAt: new Date('2026-09-06T00:00:00.000Z'),
      locale: 'id-ID',
      timezone: 'Asia/Jakarta',
      storagePurgeAt: null,
      storagePurgeWarnedAt: null,
      storagePurgeFinalWarningAt: null,
    } as User;
    const userRepository = {
      createQueryBuilder: () => ({
        where() {
          return this;
        },
        andWhere() {
          return this;
        },
        getMany: async () => [user],
      }),
      findOneOrFail: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
      find: vi
        .fn()
        .mockImplementationOnce(async () => [user])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]),
      update: vi.fn(),
    };
    const attachmentRepository = {};
    const manager = {
      getRepository: (entity: unknown) =>
        entity === User ? userRepository : attachmentRepository,
      query: usedBytes(60 * MB),
    };
    const source = {
      getRepository: manager.getRepository,
      transaction: async (work: (value: typeof manager) => Promise<void>) =>
        work(manager),
    } as unknown as DataSource;
    const delivery = {
      deliver: vi.fn().mockResolvedValue({}),
    } as unknown as DeliveryService;
    const mail = mailQueue();
    const service = new StorageRetentionService(
      source,
      {} as ObjectStorage,
      delivery,
      mail,
      config,
    );

    await service.sweep(now);

    expect(user).toMatchObject({
      plan: 'free',
      planExpiresAt: null,
      storagePurgeAt: new Date('2026-09-17T00:00:00.000Z'),
    });
    expect(delivery.deliver).toHaveBeenCalledOnce();
    expect(userRepository.update).toHaveBeenCalledWith(expect.anything(), {
      storagePurgeWarnedAt: now,
    });
    expect(mail.enqueueOnce).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: 'Satsy Pro kamu sudah berakhir',
        text: expect.stringContaining('17 September 2026'),
      }),
      `plan-ended:user-1:${new Date('2026-09-06T00:00:00.000Z').getTime()}`,
    );
  });

  it('downgrades without any deadline when the files already fit in Free', async () => {
    const now = new Date('2026-09-10T00:00:00.000Z');
    const user = {
      id: 'user-1',
      plan: 'max',
      planExpiresAt: new Date('2026-09-06T00:00:00.000Z'),
      locale: 'id-ID',
      timezone: 'Asia/Jakarta',
      storagePurgeAt: null,
      storagePurgeWarnedAt: null,
      storagePurgeFinalWarningAt: null,
    } as User;
    const userRepository = {
      createQueryBuilder: () => ({
        where() {
          return this;
        },
        andWhere() {
          return this;
        },
        getMany: async () => [user],
      }),
      findOneOrFail: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
      find: vi.fn().mockResolvedValue([]),
      update: vi.fn(),
    };
    const manager = {
      getRepository: () => userRepository,
      query: usedBytes(50 * MB),
    };
    const source = {
      getRepository: manager.getRepository,
      transaction: async (work: (value: typeof manager) => Promise<void>) =>
        work(manager),
    } as unknown as DataSource;
    const mail = mailQueue();
    const service = new StorageRetentionService(
      source,
      {} as ObjectStorage,
      { deliver: vi.fn() } as unknown as DeliveryService,
      mail,
      config,
    );

    await service.sweep(now);

    expect(user).toMatchObject({ plan: 'free', storagePurgeAt: null });
    expect(mail.enqueueOnce).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.not.stringContaining('dihapus permanen'),
      }),
      expect.any(String),
    );
  });

  it('deletes the oldest objects, each once, until the rest fits in 50 MB', async () => {
    const now = new Date('2026-09-17T00:00:00.000Z');
    const user = {
      id: 'user-1',
      plan: 'free',
      storagePurgeAt: new Date('2026-09-16T00:00:00.000Z'),
      storagePurgeWarnedAt: new Date('2026-09-10T00:00:00.000Z'),
      storagePurgeFinalWarningAt: new Date('2026-09-16T00:00:00.000Z'),
    } as User;
    const userRepository = {
      createQueryBuilder: () => ({
        where() {
          return this;
        },
        andWhere() {
          return this;
        },
        getMany: async () => [],
      }),
      find: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([user]),
      findOneOrFail: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
      update: vi.fn(),
    };
    const updates = attachmentUpdates();
    const attachmentRepository = {
      find: vi
        .fn()
        .mockResolvedValue([
          { storageKey: 'attachments/user-1/old.pdf' },
          { storageKey: 'attachments/user-1/old.pdf' },
          { storageKey: 'attachments/user-1/older-still-fits.pdf' },
          { storageKey: 'attachments/user-1/new.pdf' },
        ]),
      createQueryBuilder: updates.createQueryBuilder,
    };
    const manager = {
      getRepository: (entity: unknown) =>
        entity === User ? userRepository : attachmentRepository,
      // Over before anything goes, still over after the first file, and
      // under after the second: the newest file survives.
      query: ((used) => vi.fn((sql: string) =>
        sql.trim().startsWith('SELECT workspace_user_id') ? Promise.resolve([]) : used()
      ))(usedBytes(70 * MB, 55 * MB, 40 * MB)),
    };
    const source = {
      getRepository: manager.getRepository,
      transaction: async (work: (value: typeof manager) => Promise<void>) =>
        work(manager),
    } as unknown as DataSource;
    const storage = {
      remove: vi.fn().mockResolvedValue(undefined),
    } as unknown as ObjectStorage;
    const mail = mailQueue();
    const service = new StorageRetentionService(
      source,
      storage,
      {} as DeliveryService,
      mail,
      config,
    );

    await service.sweep(now);

    expect(attachmentRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({ order: { createdAt: 'ASC' } }),
    );
    expect(storage.remove).toHaveBeenCalledTimes(2);
    expect(storage.remove).not.toHaveBeenCalledWith(
      'attachments/user-1/new.pdf',
    );
    expect(updates.cleared).toEqual([
      'attachments/user-1/old.pdf',
      'attachments/user-1/older-still-fits.pdf',
    ]);
    expect(user).toMatchObject({
      storagePurgeAt: null,
      storagePurgeWarnedAt: null,
      storagePurgeFinalWarningAt: null,
    });
  });

  it('deletes nothing when the account got under 50 MB in time', async () => {
    const now = new Date('2026-09-17T00:00:00.000Z');
    const user = {
      id: 'user-1',
      plan: 'free',
      storagePurgeAt: new Date('2026-09-16T00:00:00.000Z'),
      storagePurgeWarnedAt: new Date('2026-09-10T00:00:00.000Z'),
      storagePurgeFinalWarningAt: new Date('2026-09-16T00:00:00.000Z'),
    } as User;
    const userRepository = {
      createQueryBuilder: () => ({
        where() {
          return this;
        },
        andWhere() {
          return this;
        },
        getMany: async () => [],
      }),
      find: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([user]),
      findOneOrFail: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    };
    const attachmentRepository = { find: vi.fn() };
    const manager = {
      getRepository: (entity: unknown) =>
        entity === User ? userRepository : attachmentRepository,
      query: usedBytes(12 * MB),
    };
    const source = {
      getRepository: manager.getRepository,
      transaction: async (work: (value: typeof manager) => Promise<void>) =>
        work(manager),
    } as unknown as DataSource;
    const storage = { remove: vi.fn() } as unknown as ObjectStorage;
    const service = new StorageRetentionService(
      source,
      storage,
      {} as DeliveryService,
      mailQueue(),
      config,
    );

    await service.sweep(now);

    expect(storage.remove).not.toHaveBeenCalled();
    expect(attachmentRepository.find).not.toHaveBeenCalled();
    expect(user).toMatchObject({
      storagePurgeAt: null,
      storagePurgeWarnedAt: null,
      storagePurgeFinalWarningAt: null,
    });
  });

  it('does not delete files when the account has upgraded', async () => {
    const now = new Date('2026-09-17T00:00:00.000Z');
    const user = {
      id: 'user-1',
      plan: 'pro',
      storagePurgeAt: new Date('2026-09-16T00:00:00.000Z'),
    } as User;
    const userRepository = {
      createQueryBuilder: () => ({
        where() {
          return this;
        },
        andWhere() {
          return this;
        },
        getMany: async () => [],
      }),
      find: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([user]),
      findOneOrFail: vi.fn().mockResolvedValue(user),
    };
    const attachmentRepository = { find: vi.fn(), update: vi.fn() };
    const manager = {
      getRepository: (entity: unknown) =>
        entity === User ? userRepository : attachmentRepository,
    };
    const source = {
      getRepository: manager.getRepository,
      transaction: async (work: (value: typeof manager) => Promise<void>) =>
        work(manager),
    } as unknown as DataSource;
    const storage = {
      remove: vi.fn(),
    } as unknown as ObjectStorage;
    const mail = mailQueue();
    const service = new StorageRetentionService(
      source,
      storage,
      {} as DeliveryService,
      mail,
      config,
    );

    await service.sweep(now);

    expect(storage.remove).not.toHaveBeenCalled();
    expect(attachmentRepository.update).not.toHaveBeenCalled();
  });

  it('retries an initial warning when its channel delivery fails', async () => {
    const now = new Date('2026-09-10T00:00:00.000Z');
    const user = {
      id: 'user-1',
      plan: 'free',
      locale: 'id-ID',
      timezone: 'Asia/Jakarta',
      storagePurgeAt: new Date('2026-09-17T00:00:00.000Z'),
      storagePurgeWarnedAt: null,
    } as User;
    const userRepository = {
      createQueryBuilder: () => ({
        where() {
          return this;
        },
        andWhere() {
          return this;
        },
        getMany: async () => [],
      }),
      find: vi
        .fn()
        .mockResolvedValueOnce([user])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]),
      update: vi.fn(),
    };
    const source = {
      getRepository: () => userRepository,
    } as unknown as DataSource;
    const delivery = {
      deliver: vi.fn().mockRejectedValue(new Error('channel unavailable')),
    } as unknown as DeliveryService;
    const mail = mailQueue();
    const service = new StorageRetentionService(
      source,
      {} as ObjectStorage,
      delivery,
      mail,
      config,
    );

    await service.sweep(now);

    expect(delivery.deliver).toHaveBeenCalledOnce();
    expect(userRepository.update).not.toHaveBeenCalled();
  });

  it('emails the day-before purge warning even when the chat cannot be reached', async () => {
    const now = new Date('2026-09-16T06:00:00.000Z');
    const user = {
      id: 'user-1',
      email: 'rina@example.test',
      plan: 'free',
      locale: 'id-ID',
      timezone: 'Asia/Jakarta',
      storagePurgeAt: new Date('2026-09-17T00:00:00.000Z'),
      storagePurgeWarnedAt: new Date('2026-09-10T00:00:00.000Z'),
      storagePurgeFinalWarningAt: null,
    } as User;
    const userRepository = {
      createQueryBuilder: () => ({
        where() {
          return this;
        },
        andWhere() {
          return this;
        },
        getMany: async () => [],
      }),
      find: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([user])
        .mockResolvedValueOnce([]),
      update: vi.fn(),
    };
    const source = {
      getRepository: () => userRepository,
    } as unknown as DataSource;
    const delivery = {
      deliver: vi.fn().mockRejectedValue(new Error('channel unavailable')),
    } as unknown as DeliveryService;
    const mail = mailQueue();
    const service = new StorageRetentionService(
      source,
      {} as ObjectStorage,
      delivery,
      mail,
      config,
    );

    await service.sweep(now);

    expect(mail.enqueueOnce).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'rina@example.test',
        subject: 'Sebagian file tersimpanmu di Satsy dihapus besok',
      }),
      `storage-purge-final:user-1:${user.storagePurgeAt!.getTime()}`,
    );
    expect(userRepository.update).not.toHaveBeenCalled();
  });
});
