import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import {
  Attachment,
  AuditLog,
  Item,
  Memory,
  User,
} from '../src/database/entities/index.js';
import { ObjectStorage } from '../src/modules/attachments/object-storage.js';
import {
  SESSION_COOKIE,
  SessionService,
} from '../src/modules/auth/session.service.js';
import { ReminderSchedulerService } from '../src/modules/reminders/reminder-scheduler.service.js';

class FakeStorage extends ObjectStorage {
  removed: string[] = [];
  get isConfigured() {
    return true;
  }
  async put() {}
  async get() {
    return Buffer.alloc(0);
  }
  async signedUrl() {
    return 'https://bucket.test/file';
  }
  async remove(key: string) {
    this.removed.push(key);
  }
}

describe('Data privacy (e2e)', () => {
  let moduleFixture: TestingModule;
  let app: INestApplication<App>;
  let source: DataSource;
  let sessions: SessionService;
  let storage: FakeStorage;
  let user: User;
  let other: User;
  let auth: string;
  const cancel = vi.fn();

  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    storage = new FakeStorage();
    moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ObjectStorage)
      .useValue(storage)
      .overrideProvider(ReminderSchedulerService)
      .useValue({ cancel, sync: vi.fn() })
      .compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    source = moduleFixture.get(DataSource);
    sessions = moduleFixture.get(SessionService);
  });

  beforeEach(async () => {
    storage.removed = [];
    cancel.mockReset();
    const users = source.getRepository(User);
    user = await users.save(
      users.create({
        googleSub: `privacy-${randomUUID()}`,
        email: 'rina@example.test',
        displayName: 'Rina',
        trialUsedAt: new Date('2026-01-01T00:00:00.000Z'),
      }),
    );
    other = await users.save(
      users.create({
        googleSub: `privacy-${randomUUID()}`,
        email: 'other@example.test',
      }),
    );
    auth = `${SESSION_COOKIE}=${sessions.mintToken(user.id)}`;
  });

  afterEach(async () => {
    await source.getRepository(AuditLog).delete({ userId: user.id });
    await source.getRepository(User).delete([user.id, other.id]);
  });

  afterAll(async () => app.close());

  it('exports only the signed-in account as JSON and records an audit', async () => {
    const items = source.getRepository(Item);
    await items.save(
      items.create({ userId: user.id, kind: 'task', title: 'Tugas Rina' }),
    );
    await items.save(
      items.create({
        userId: other.id,
        kind: 'task',
        title: 'Rahasia orang lain',
      }),
    );

    const response = await api()
      .get('/api/v1/users/data-export?format=json')
      .set('Cookie', auth)
      .expect(200);

    expect(response.headers['content-disposition']).toContain('satsy-data-');
    expect(response.body.account.email).toBe('rina@example.test');
    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0].title).toBe('Tugas Rina');
    expect(JSON.stringify(response.body)).not.toContain('Rahasia orang lain');
    await expect(
      source.getRepository(AuditLog).findOneBy({
        userId: user.id,
        action: 'data_export',
      }),
    ).resolves.not.toBeNull();
  });

  it('exports spreadsheet-safe item CSV', async () => {
    await source.getRepository(Item).save(
      source.getRepository(Item).create({
        userId: user.id,
        kind: 'contact',
        title: 'Rina, "Vendor"',
      }),
    );

    const response = await api()
      .get('/api/v1/users/data-export?format=csv')
      .set('Cookie', auth)
      .buffer(true)
      .parse((res, callback) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (body += chunk));
        res.on('end', () => callback(null, body));
      })
      .expect(200);

    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.body).toContain('"Rina, ""Vendor"""');
  });

  it('requires the exact phrase before deleting account data', async () => {
    await api()
      .delete('/api/v1/users/account')
      .set('Cookie', auth)
      .send({ confirmation: 'hapus' })
      .expect(400);

    await expect(
      source.getRepository(User).findOneBy({ id: user.id }),
    ).resolves.not.toBeNull();
  });

  it('removes owned data, objects and reminder jobs, then closes access', async () => {
    const item = await source.getRepository(Item).save(
      source.getRepository(Item).create({
        userId: user.id,
        kind: 'reminder',
        title: 'Rahasia',
        dueAt: new Date('2030-01-01T00:00:00.000Z'),
      }),
    );
    await source.getRepository(Memory).save(
      source.getRepository(Memory).create({
        userId: user.id,
        kind: 'fact',
        content: 'Data pribadi',
      }),
    );
    await source.getRepository(Attachment).save(
      source.getRepository(Attachment).create({
        userId: user.id,
        filename: 'ktp.pdf',
        mimeType: 'application/pdf',
        sizeBytes: '100',
        storageKey: `attachments/${user.id}/ktp.pdf`,
        extractionStatus: 'done',
      }),
    );

    await api()
      .delete('/api/v1/users/account')
      .set('Cookie', auth)
      .send({ confirmation: 'HAPUS AKUN' })
      .expect(204);

    expect(storage.removed).toEqual([`attachments/${user.id}/ktp.pdf`]);
    expect(cancel).toHaveBeenCalledWith(item.id);
    expect(
      await source.getRepository(Item).count({ where: { userId: user.id } }),
    ).toBe(0);
    expect(
      await source.getRepository(Memory).count({ where: { userId: user.id } }),
    ).toBe(0);
    const tombstone = await source.getRepository(User).findOne({
      where: { id: user.id },
      withDeleted: true,
    });
    expect(tombstone).toMatchObject({
      email: `deleted+${user.id}@deleted.invalid`,
      displayName: null,
      trialUsedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    expect(tombstone?.deletedAt).not.toBeNull();
    await api().get('/api/v1/auth/me').set('Cookie', auth).expect(401);
    await expect(
      source.getRepository(AuditLog).findOneBy({
        userId: user.id,
        action: 'data_delete',
      }),
    ).resolves.not.toBeNull();
  });
});
