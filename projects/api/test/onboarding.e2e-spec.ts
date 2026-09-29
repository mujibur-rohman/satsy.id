import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { User, UserPreference } from '../src/database/entities/index.js';
import {
  SESSION_COOKIE,
  SessionService,
} from '../src/modules/auth/session.service.js';

/** The acceptance criteria of F01 §5, as far as the API can answer for them. */
describe('Onboarding (e2e)', () => {
  let moduleFixture: TestingModule;
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let sessions: SessionService;
  let user: User;
  let auth: string;

  const api = () => request(app.getHttpServer());
  const state = async () =>
    (await api().get('/api/v1/onboarding').set('Cookie', auth)).body;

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
        timezone: 'Asia/Makassar',
      }),
    );
    auth = `${SESSION_COOKIE}=${sessions.mintToken(user.id)}`;
  });

  afterEach(async () => {
    await dataSource.query('DELETE FROM audit_log WHERE user_id = $1', [
      user.id,
    ]);
    await dataSource.getRepository(User).delete(user.id);
  });

  afterAll(async () => {
    await app.close();
  });

  it('starts at the survey, on the free plan', async () => {
    const initial = await state();
    expect(initial).not.toHaveProperty('trialAvailable');
    expect(initial).toMatchObject({
      completedStep: null,
      nextStep: 'survey',
      plan: 'free',
      whatsappAvailable: false,
      linkedChannels: [],
    });
  });

  it('lets the survey be skipped without blocking', async () => {
    await api()
      .post('/api/v1/onboarding/survey')
      .set('Cookie', auth)
      .send({})
      .expect(204);

    expect(await state()).toMatchObject({
      completedStep: 'survey',
      nextStep: 'plan',
    });
  });

  it('stores needs, timezone, and the close friend default', async () => {
    await api()
      .post('/api/v1/onboarding/survey')
      .set('Cookie', auth)
      .send({ needs: ['tasks', 'files'], timezone: 'Asia/Jakarta' })
      .expect(204);

    const preference = await dataSource
      .getRepository(UserPreference)
      .findOneByOrFail({ userId: user.id });
    expect(preference.needs).toEqual(['tasks', 'files']);
    expect(preference.persona).toBe('ramah');
    expect(
      (await dataSource.getRepository(User).findOneByOrFail({ id: user.id }))
        .timezone,
    ).toBe('Asia/Jakarta');
  });

  it('rejects a persona selection during onboarding', async () => {
    await api()
      .post('/api/v1/onboarding/survey')
      .set('Cookie', auth)
      .send({ needs: ['tasks'], persona: 'tegas' })
      .expect(400);
  });

  it('keeps the friendly default when the survey is skipped', async () => {
    await api()
      .post('/api/v1/onboarding/survey')
      .set('Cookie', auth)
      .send({})
      .expect(204);

    await expect(
      dataSource.getRepository(UserPreference).findOneByOrFail({
        userId: user.id,
      }),
    ).resolves.toMatchObject({ persona: 'ramah' });
  });

  it('rejects a survey answer that is not one of the offered options', async () => {
    await api()
      .post('/api/v1/onboarding/survey')
      .set('Cookie', auth)
      .send({ needs: ['astronaut'] })
      .expect(400);
  });

  it('rejects an invalid timezone without advancing', async () => {
    await api()
      .post('/api/v1/onboarding/survey')
      .set('Cookie', auth)
      .send({ timezone: 'Mars/Olympus' })
      .expect(400);
    expect((await state()).nextStep).toBe('survey');
  });

  it('no longer offers a trial', async () => {
    await api()
      .post('/api/v1/onboarding/plan')
      .set('Cookie', auth)
      .send({ plan: 'trial' })
      .expect(400);

    expect(await state()).toMatchObject({ plan: 'free', completedStep: null });
  });

  it('refuses to move past the plan screen as paid without a payment', async () => {
    await api()
      .post('/api/v1/onboarding/plan')
      .set('Cookie', auth)
      .send({ plan: 'paid' })
      .expect(409);
  });

  it('refuses to finish onboarding with no channel at all', async () => {
    await api()
      .post('/api/v1/onboarding/channels')
      .set('Cookie', auth)
      .send({ channels: [] })
      .expect(400);

    expect((await state()).onboardedAt).toBeNull();
  });

  it('keeps WhatsApp away from the free plan', async () => {
    await api()
      .post('/api/v1/onboarding/channels')
      .set('Cookie', auth)
      .send({ channels: ['whatsapp'] })
      .expect(403);
  });

  it('issues the Telegram deep link and finishes onboarding', async () => {
    const response = await api()
      .post('/api/v1/onboarding/channels')
      .set('Cookie', auth)
      .send({ channels: ['telegram'] })
      .expect(201);

    expect(response.body.telegram.deepLink).toMatch(
      /^https:\/\/t\.me\/\w+\?start=lnk_/,
    );
    expect(response.body.whatsappDeferred).toBe(false);

    expect(await state()).toMatchObject({
      nextStep: null,
      completedStep: 'channels',
    });
    expect((await state()).onboardedAt).not.toBeNull();
  });

  /**
   * The trap this guards: a checkout that finishes after the user already
   * moved on posts to `/onboarding/plan` again. Writing the step
   * unconditionally would send the user back a screen and ask again for
   * something they already answered.
   */
  it('does not move onboarding backwards when a paid plan lands from a later screen', async () => {
    await api().post('/api/v1/onboarding/survey').set('Cookie', auth).send({});
    await api()
      .post('/api/v1/onboarding/plan')
      .set('Cookie', auth)
      .send({ plan: 'free' })
      .expect(204);
    await api()
      .post('/api/v1/onboarding/channels')
      .set('Cookie', auth)
      .send({ channels: ['telegram'] })
      .expect(201);

    await dataSource.getRepository(User).update(user.id, {
      plan: 'pro',
      planExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
    await api()
      .post('/api/v1/onboarding/plan')
      .set('Cookie', auth)
      .send({ plan: 'paid' })
      .expect(204);

    expect(await state()).toMatchObject({
      completedStep: 'channels',
      nextStep: null,
      plan: 'pro',
      whatsappAvailable: true,
    });
  });

  it('records the step it actually reached, not the last screen posted', async () => {
    await api().post('/api/v1/onboarding/survey').set('Cookie', auth).send({});
    await api()
      .post('/api/v1/onboarding/plan')
      .set('Cookie', auth)
      .send({ plan: 'free' })
      .expect(204);

    // Going back to change an earlier answer still saves the answer, but the
    // progress marker stays where the user actually got to.
    await api()
      .post('/api/v1/onboarding/survey')
      .set('Cookie', auth)
      .send({ needs: ['notes'] })
      .expect(204);

    expect(await state()).toMatchObject({
      completedStep: 'plan',
      nextStep: 'channels',
    });

    const preference = await dataSource
      .getRepository(UserPreference)
      .findOneByOrFail({ userId: user.id });
    expect(preference.needs).toEqual(['notes']);
  });

  /** F01 §4.5: Telegram is instant, so it goes first and WhatsApp waits. */
  it('rejects selecting two active channels', async () => {
    await dataSource.getRepository(User).update(user.id, {
      plan: 'pro',
      planExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    const response = await api()
      .post('/api/v1/onboarding/channels')
      .set('Cookie', auth)
      .send({ channels: ['telegram', 'whatsapp'] })
      .expect(400);

    expect(response.body.statusCode).toBe(400);
  });
});
