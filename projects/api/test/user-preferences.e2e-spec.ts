import { randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import {
  AuditLog,
  ChannelLink,
  Item,
  User,
  UserPreference,
} from '../src/database/entities/index.js';
import {
  SESSION_COOKIE,
  SessionService,
} from '../src/modules/auth/session.service.js';
import { ReminderSchedulerService } from '../src/modules/reminders/reminder-scheduler.service.js';

describe('User preferences (e2e)', () => {
  let moduleFixture: TestingModule;
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let sessions: SessionService;
  let user: User;
  let auth: string;
  const sync = vi.fn();

  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ReminderSchedulerService)
      .useValue({ sync })
      .compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    dataSource = moduleFixture.get(DataSource);
    sessions = moduleFixture.get(SessionService);
  });

  beforeEach(async () => {
    sync.mockReset();
    const users = dataSource.getRepository(User);
    user = await users.save(
      users.create({
        googleSub: `test-${randomUUID()}`,
        email: 'rina@example.test',
        displayName: 'Rina',
        timezone: 'Asia/Jakarta',
      }),
    );
    auth = `${SESSION_COOKIE}=${sessions.mintToken(user.id)}`;
  });

  afterEach(async () => {
    await dataSource.getRepository(AuditLog).delete({ userId: user.id });
    await dataSource.getRepository(User).delete(user.id);
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns defaults when no preference row exists yet', async () => {
    const response = await api()
      .get('/api/v1/users/preferences')
      .set('Cookie', auth)
      .expect(200);

    expect(response.body).toEqual({
      persona: 'ramah',
      timezone: 'Asia/Jakarta',
      locale: 'id-ID',
      primaryChannel: 'telegram',
    });
  });

  it('updates preferences and records only the changed values', async () => {
    const response = await api()
      .patch('/api/v1/users/preferences')
      .set('Cookie', auth)
      .send({ persona: 'tegas', locale: 'id-ID' })
      .expect(200);

    expect(response.body).toMatchObject({ persona: 'tegas', locale: 'id-ID' });
    await expect(
      dataSource.getRepository(UserPreference).findOneByOrFail({
        userId: user.id,
      }),
    ).resolves.toMatchObject({ persona: 'tegas' });
    const audit = await dataSource.getRepository(AuditLog).findOneByOrFail({
      userId: user.id,
      action: 'preference_change',
    });
    expect(audit.metadata).toEqual({
      changes: { persona: { from: 'ramah', to: 'tegas' } },
    });
  });

  it('switches the agent locale to English and records the change', async () => {
    const response = await api()
      .patch('/api/v1/users/preferences')
      .set('Cookie', auth)
      .send({ locale: 'en-US' })
      .expect(200);

    expect(response.body.locale).toBe('en-US');
    await expect(
      dataSource.getRepository(User).findOneByOrFail({ id: user.id }),
    ).resolves.toMatchObject({ locale: 'en-US' });
    const audit = await dataSource.getRepository(AuditLog).findOneByOrFail({
      userId: user.id,
      action: 'preference_change',
    });
    expect(audit.metadata).toEqual({
      changes: { locale: { from: 'id-ID', to: 'en-US' } },
    });
  });

  it('rejects an unsupported locale without changing the user', async () => {
    await api()
      .patch('/api/v1/users/preferences')
      .set('Cookie', auth)
      .send({ locale: 'fr-FR' })
      .expect(400);

    await expect(
      dataSource.getRepository(User).findOneByOrFail({ id: user.id }),
    ).resolves.toMatchObject({ locale: 'id-ID' });
  });

  it('rejects an unknown timezone without changing the user', async () => {
    await api()
      .patch('/api/v1/users/preferences')
      .set('Cookie', auth)
      .send({ timezone: 'WIB' })
      .expect(400);

    await expect(
      dataSource.getRepository(User).findOneByOrFail({ id: user.id }),
    ).resolves.toMatchObject({ timezone: 'Asia/Jakarta' });
  });

  it('localizes authenticated API errors using the stored account locale', async () => {
    await dataSource.getRepository(User).update(user.id, { locale: 'en-US' });

    const response = await api()
      .patch('/api/v1/users/preferences')
      .set('Cookie', auth)
      .send({ timezone: 'WIB' })
      .expect(400);

    expect(response.body.message).toBe('That timezone is not recognized.');
  });

  it('rolls every write back when the primary channel is not linked', async () => {
    await api()
      .patch('/api/v1/users/preferences')
      .set('Cookie', auth)
      .send({ persona: 'tegas', primaryChannel: 'whatsapp' })
      .expect(400);

    expect(
      await dataSource.getRepository(UserPreference).findOneBy({
        userId: user.id,
      }),
    ).toBeNull();
  });

  it('accepts an active linked channel as the primary channel', async () => {
    const links = dataSource.getRepository(ChannelLink);
    await links.save(
      links.create({
        userId: user.id,
        channel: 'whatsapp',
        channelUserId: `${randomUUID()}@s.whatsapp.net`,
        verifiedAt: new Date(),
        isActive: true,
      }),
    );

    const response = await api()
      .patch('/api/v1/users/preferences')
      .set('Cookie', auth)
      .send({ primaryChannel: 'whatsapp' })
      .expect(200);

    expect(response.body.primaryChannel).toBe('whatsapp');
  });

  it('keeps reminder wall clocks and reschedules after a timezone change', async () => {
    const items = dataSource.getRepository(Item);
    const reminder = await items.save(
      items.create({
        userId: user.id,
        kind: 'reminder',
        title: 'Standup jam 9.15',
        dueAt: new Date('2030-01-10T02:15:00.000Z'),
        recurrenceUntil: new Date('2030-02-10T16:59:00.000Z'),
      }),
    );

    await api()
      .patch('/api/v1/users/preferences')
      .set('Cookie', auth)
      .send({ timezone: 'Asia/Makassar' })
      .expect(200);

    const shifted = await items.findOneByOrFail({ id: reminder.id });
    expect(shifted.dueAt?.toISOString()).toBe('2030-01-10T01:15:00.000Z');
    expect(shifted.recurrenceUntil?.toISOString()).toBe(
      '2030-02-10T15:59:00.000Z',
    );
    expect(sync).toHaveBeenCalledOnce();
    expect(sync.mock.calls[0][0]).toMatchObject({ id: reminder.id });
  });
});
