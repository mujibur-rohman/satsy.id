import { randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { AuditLog, User } from '../src/database/entities/index.js';
import {
  SESSION_COOKIE,
  SessionService,
} from '../src/modules/auth/session.service.js';

describe('User account (e2e)', () => {
  let moduleFixture: TestingModule;
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let sessions: SessionService;
  let user: User;
  let auth: string;

  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    dataSource = moduleFixture.get(DataSource);
    sessions = moduleFixture.get(SessionService);
  });

  beforeEach(async () => {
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

  it('updates the display name without changing the email', async () => {
    const response = await api()
      .patch('/api/v1/users/account')
      .set('Cookie', auth)
      .send({ displayName: '  Rina Putri  ' })
      .expect(200);

    expect(response.body).toEqual({
      email: 'rina@example.test',
      displayName: 'Rina Putri',
    });
    await expect(
      dataSource.getRepository(User).findOneByOrFail({ id: user.id }),
    ).resolves.toMatchObject({
      email: 'rina@example.test',
      displayName: 'Rina Putri',
    });
    await expect(
      dataSource.getRepository(AuditLog).findOneByOrFail({
        userId: user.id,
        action: 'account_change',
      }),
    ).resolves.toMatchObject({
      target: 'user_account',
      metadata: { fields: ['displayName'] },
    });
  });

  it('rejects an empty name and attempts to change the email', async () => {
    await api()
      .patch('/api/v1/users/account')
      .set('Cookie', auth)
      .send({ displayName: '   ' })
      .expect(400);

    await api()
      .patch('/api/v1/users/account')
      .set('Cookie', auth)
      .send({ displayName: 'Rina', email: 'other@example.test' })
      .expect(400);

    await expect(
      dataSource.getRepository(User).findOneByOrFail({ id: user.id }),
    ).resolves.toMatchObject({
      email: 'rina@example.test',
      displayName: 'Rina',
    });
  });
});
