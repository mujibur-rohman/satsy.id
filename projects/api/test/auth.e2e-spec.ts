import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { User } from '../src/database/entities/index.js';
import {
  SESSION_COOKIE,
  SessionService,
} from '../src/modules/auth/session.service.js';

describe('Auth (e2e)', () => {
  let moduleFixture: TestingModule;
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let sessions: SessionService;
  let user: User;

  const cookie = (token: string): string => `${SESSION_COOKIE}=${token}`;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    dataSource = moduleFixture.get(DataSource);
    sessions = moduleFixture.get(SessionService);

    const users = dataSource.getRepository(User);
    user = await users.save(
      users.create({
        googleSub: `test-${randomUUID()}`,
        email: 'rina@example.test',
        displayName: 'Rina',
        timezone: 'Asia/Makassar',
      }),
    );
  });

  afterAll(async () => {
    await dataSource.getRepository(User).delete(user.id);
    await app.close();
  });

  /** The guard is global, so this is really a test of every future route. */
  it('refuses a private route with no session', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .expect(401);

    expect(response.body).toMatchObject({
      statusCode: 401,
      path: '/api/v1/auth/me',
    });
  });

  it('refuses a session cookie that is not a valid token', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookie('not-a-jwt'))
      .expect(401);
  });

  /**
   * Both tokens are signed with the same secret, so only the `typ` claim keeps
   * a ten-minute OAuth state from being spent as a thirty-day session.
   */
  it('refuses an OAuth state token used as a session', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookie(sessions.issueState('Asia/Jakarta')))
      .expect(401);
  });

  it('carries the public locale through the signed OAuth state', () => {
    const state = sessions.issueState('Asia/Jakarta', 'en-US');

    expect(sessions.readState(state)).toMatchObject({
      timezone: 'Asia/Jakarta',
      locale: 'en-US',
    });
  });

  it('returns the account behind a valid session', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookie(sessions.mintToken(user.id)))
      .expect(200);

    expect(response.body).toMatchObject({
      id: user.id,
      email: 'rina@example.test',
      timezone: 'Asia/Makassar',
      plan: 'free',
      onboardedAt: null,
    });
    // Columns the dashboard has no business seeing.
    expect(response.body).not.toHaveProperty('googleSub');
    expect(response.body).not.toHaveProperty('trialUsedAt');
  });

  it('sends a failed callback back to the web app rather than showing an error', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/auth/google/callback?error=access_denied')
      .expect(302);

    expect(response.headers.location).toContain('auth_error=access_denied');
  });

  it('clears the cookie on sign out', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .expect(204);

    expect(response.headers['set-cookie'][0]).toContain(`${SESSION_COOKIE}=;`);
  });

  it('keeps unknown routes a 404, not a 401', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/does-not-exist')
      .expect(404);
  });
});
