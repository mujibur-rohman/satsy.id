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

describe('StorageRetentionService', () => {
  it('sets the purge deadline seven days ahead', () => {
    const now = new Date('2026-09-10T00:00:00.000Z');

    expect(storagePurgeDate(now).toISOString()).toBe(
      '2026-09-17T00:00:00.000Z',
    );
  });

  it('downgrades an expired plan and starts a seven-day warning window', async () => {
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
    const attachmentRepository = {
      exists: vi.fn().mockResolvedValue(true),
    };
    const manager = {
      getRepository: (entity: unknown) =>
        entity === User ? userRepository : attachmentRepository,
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

  it('deletes each object once and leaves attachment history without bytes', async () => {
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
    const attachmentRepository = {
      find: vi
        .fn()
        .mockResolvedValue([
          { storageKey: 'attachments/user-1/file.pdf' },
          { storageKey: 'attachments/user-1/file.pdf' },
        ]),
      update: vi.fn(),
    };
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

    expect(storage.remove).toHaveBeenCalledTimes(1);
    expect(storage.remove).toHaveBeenCalledWith('attachments/user-1/file.pdf');
    expect(attachmentRepository.update).toHaveBeenCalledWith(
      expect.anything(),
      { storageKey: null, sizeBytes: '0', sha256: null },
    );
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
        subject: 'File tersimpanmu di Satsy dihapus besok',
      }),
      `storage-purge-final:user-1:${user.storagePurgeAt!.getTime()}`,
    );
    expect(userRepository.update).not.toHaveBeenCalled();
  });
});
