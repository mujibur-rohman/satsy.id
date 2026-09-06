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

  it('starts at the survey and offers the trial', async () => {
    expect(await state()).toMatchObject({
      completedStep: null,
      nextStep: 'survey',
      plan: 'free',
      trialAvailable: true,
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

  /**
   * The trap this guards: onboarding writes preferences one screen at a time,
   * so a survey answered before the consent screen must not leave a row that
   * says yes to proactive messages.
   */
  it('does not turn proactive messages on as a side effect of the survey', async () => {
    await api()
      .post('/api/v1/onboarding/survey')
      .set('Cookie', auth)
      .send({ useCase: 'kerja', role: 'freelance' })
      .expect(204);

    expect((await state()).proactiveEnabled).toBe(false);

    const preference = await dataSource
      .getRepository(UserPreference)
      .findOneByOrFail({ userId: user.id });
    expect(preference.proactiveEnabled).toBe(false);
    expect(preference.useCase).toBe('kerja');
  });

  it('rejects a survey answer that is not one of the offered options', async () => {
    await api()
      .post('/api/v1/onboarding/survey')
      .set('Cookie', auth)
      .send({ role: 'astronaut' })
      .expect(400);
  });

  it('starts the trial without asking for payment, and opens WhatsApp', async () => {
    await api()
      .post('/api/v1/onboarding/plan')
      .set('Cookie', auth)
      .send({ plan: 'trial' })
      .expect(204);

    const after = await state();
    expect(after).toMatchObject({
      plan: 'trial',
      whatsappAvailable: true,
      trialAvailable: false,
    });

    const days =
      (Date.parse(after.planExpiresAt) - Date.now()) / (24 * 60 * 60 * 1000);
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
  });

  it('allows the trial exactly once', async () => {
    await api()
      .post('/api/v1/onboarding/plan')
      .set('Cookie', auth)
      .send({ plan: 'trial' });
    await api()
      .post('/api/v1/onboarding/plan')
      .set('Cookie', auth)
      .send({ plan: 'trial' })
      .expect(409);

    const before = await dataSource
      .getRepository(User)
      .findOneByOrFail({ id: user.id });
    expect(before.trialUsedAt).not.toBeNull();
  });

  it('records proactive consent in the audit log', async () => {
    await api()
      .post('/api/v1/onboarding/proactive')
      .set('Cookie', auth)
      .send({ enabled: true })
      .expect(204);

    expect((await state()).proactiveEnabled).toBe(true);

    const entries = await dataSource.query<
      { action: string; metadata: { enabled: boolean } }[]
    >('SELECT action, metadata FROM audit_log WHERE user_id = $1', [user.id]);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      action: 'consent_change',
      metadata: { enabled: true },
    });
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
   * The trap this guards: F01 §4.5 puts a "start the trial" button on the
   * channels screen, and it posts to `/onboarding/plan`. Writing the step
   * unconditionally would send the user back to the consent screen and ask
   * again for a decision they already made.
   */
  it('does not move onboarding backwards when the trial starts from the last screen', async () => {
    await api()
      .post('/api/v1/onboarding/survey')
      .set('Cookie', auth)
      .send({});
    await api()
      .post('/api/v1/onboarding/plan')
      .set('Cookie', auth)
      .send({ plan: 'free' });
    await api()
      .post('/api/v1/onboarding/proactive')
      .set('Cookie', auth)
      .send({ enabled: true })
      .expect(204);

    expect(await state()).toMatchObject({ nextStep: 'channels' });

    // The upsell on the channels screen.
    await api()
      .post('/api/v1/onboarding/plan')
      .set('Cookie', auth)
      .send({ plan: 'trial' })
      .expect(204);

    const after = await state();
    expect(after).toMatchObject({
      completedStep: 'proactive',
      nextStep: 'channels',
      plan: 'trial',
      whatsappAvailable: true,
    });

    // The consent already given stays given, and is not asked for twice.
    expect(after.proactiveEnabled).toBe(true);
    const entries = await dataSource.query<{ action: string }[]>(
      'SELECT action FROM audit_log WHERE user_id = $1',
      [user.id],
    );
    expect(entries).toHaveLength(1);
  });

  it('records the step it actually reached, not the last screen posted', async () => {
    await api()
      .post('/api/v1/onboarding/survey')
      .set('Cookie', auth)
      .send({});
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
      .send({ useCase: 'pribadi' })
      .expect(204);

    expect(await state()).toMatchObject({
      completedStep: 'plan',
      nextStep: 'proactive',
    });

    const preference = await dataSource
      .getRepository(UserPreference)
      .findOneByOrFail({ userId: user.id });
    expect(preference.useCase).toBe('pribadi');
  });

  /** F01 §4.5: Telegram is instant, so it goes first and WhatsApp waits. */
  it('holds the WhatsApp offer back when both channels are chosen', async () => {
    await api()
      .post('/api/v1/onboarding/plan')
      .set('Cookie', auth)
      .send({ plan: 'trial' });

    const response = await api()
      .post('/api/v1/onboarding/channels')
      .set('Cookie', auth)
      .send({ channels: ['telegram', 'whatsapp'] })
      .expect(201);

    expect(response.body.telegram).not.toBeNull();
    expect(response.body.whatsapp).toBeNull();
    expect(response.body.whatsappDeferred).toBe(true);
  });
});
