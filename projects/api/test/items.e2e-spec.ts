import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { Item, User } from '../src/database/entities/index.js';
import { PLAN_LIMITS } from '../src/modules/users/plan.js';
import {
  SESSION_COOKIE,
  SessionService,
} from '../src/modules/auth/session.service.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

describe('Items (e2e)', () => {
  let moduleFixture: TestingModule;
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let sessions: SessionService;
  let rina: User;
  let dimas: User;
  let auth: string;
  /** Every user made during a test, so a failing assertion cannot leak rows. */
  let created: string[] = [];

  const api = () => request(app.getHttpServer());
  const soon = (offset = HOUR) => new Date(Date.now() + offset).toISOString();

  const newUser = async (
    name: string,
    patch: Partial<User> = {},
  ): Promise<User> => {
    const users = dataSource.getRepository(User);
    const user = await users.save(
      users.create({
        googleSub: `test-${randomUUID()}`,
        email: `${name}@example.test`,
        ...patch,
      }),
    );
    // Registered for teardown here rather than at each call site: a failing
    // assertion would skip a delete written after it, and the leaked rows then
    // show up as phantom accounts in the scheduler's recovery sweep.
    created.push(user.id);

    return user;
  };

  // Not async: the supertest Test object has to come back unwrapped so
  // `.expect()` still chains off it.
  const create = (body: Record<string, unknown>, cookie = auth) =>
    api().post('/api/v1/items').set('Cookie', cookie).send(body);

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
    created = [];
    rina = await newUser('rina');
    dimas = await newUser('dimas');
    auth = `${SESSION_COOKIE}=${sessions.mintToken(rina.id)}`;
  });

  afterEach(async () => {
    await dataSource.getRepository(User).delete(created);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('creating', () => {
    it('creates an event with its complete interval', async () => {
      const dueAt = soon(2 * HOUR);
      const endsAt = soon(3 * HOUR);
      const response = await create({
        kind: 'event',
        title: 'presentasi proyek',
        dueAt,
        endsAt,
        allDay: false,
      }).expect(201);

      expect(response.body).toMatchObject({
        kind: 'event',
        title: 'presentasi proyek',
        dueAt,
        endsAt,
        allDay: false,
      });
    });

    it('rejects an event without a complete, forward-moving interval', async () => {
      await create({ kind: 'event', title: 'tanpa waktu' }).expect(400);
      await create({
        kind: 'event',
        title: 'tanpa selesai',
        dueAt: soon(2 * HOUR),
      }).expect(400);
      await create({
        kind: 'event',
        title: 'waktu terbalik',
        dueAt: soon(3 * HOUR),
        endsAt: soon(2 * HOUR),
      }).expect(400);
    });
    it('returns the advance notice it was given', async () => {
      const response = await create({
        kind: 'event',
        title: 'rapat dengan ancang-ancang',
        dueAt: soon(2 * HOUR),
        endsAt: soon(3 * HOUR),
        leadMinutes: 15,
      }).expect(201);

      expect(response.body.leadMinutes).toBe(15);

      const reread = await api()
        .get(`/api/v1/items/${response.body.id}`)
        .set('Cookie', auth)
        .expect(200);

      expect(reread.body.leadMinutes).toBe(15);
    });

    it('creates a task with no time at all', async () => {
      const response = await create({
        kind: 'task',
        title: 'revisi proposal klien A',
      }).expect(201);

      expect(response.body).toMatchObject({
        kind: 'task',
        status: 'active',
        title: 'revisi proposal klien A',
        dueAt: null,
        createdBy: 'ai',
      });
    });

    it('creates a contact with structured details', async () => {
      const response = await create({
        kind: 'contact',
        title: 'Rina Pratama',
        contactEmail: 'rina@example.com',
        contactPhone: '+62 812 3456 7890',
        contactCompany: 'Alunika',
        body: 'PIC untuk proyek situs.',
      }).expect(201);

      expect(response.body).toMatchObject({
        kind: 'contact',
        title: 'Rina Pratama',
        contactEmail: 'rina@example.com',
        contactPhone: '+62 812 3456 7890',
        contactCompany: 'Alunika',
      });
    });

    /** F03 §7: a reminder for a moment already gone can never fire. */
    it('refuses a reminder whose time has passed', async () => {
      await create({
        kind: 'reminder',
        title: 'lewat',
        dueAt: soon(-HOUR),
      }).expect(400);
    });

    /** Same rule, recurring: move to the next occurrence instead of refusing. */
    it('shifts a recurring reminder to its next occurrence', async () => {
      const response = await create({
        kind: 'reminder',
        title: 'bayar kos',
        dueAt: soon(-2 * DAY),
        recurrence: 'FREQ=DAILY',
      }).expect(201);

      expect(Date.parse(response.body.dueAt)).toBeGreaterThan(Date.now());
    });

    it('rejects a recurrence it cannot parse', async () => {
      await create({
        kind: 'reminder',
        title: 'tiap senin',
        dueAt: soon(),
        recurrence: 'every monday please',
      }).expect(400);
    });

    it('rejects a field that is not part of the contract', async () => {
      await create({ kind: 'task', title: 'x', userId: dimas.id }).expect(400);
    });
  });

  /**
   * F03 §7: the date someone writes and the date their rule produces are not
   * the same date. Storing the written one fires the reminder once on the
   * wrong day before the rule takes over.
   */
  describe('repeating', () => {
    /** The next Tuesday at 09:00 UTC, always comfortably in the future. */
    const nextTuesday = (): Date => {
      const date = new Date(Date.now() + 8 * DAY);
      date.setUTCDate(date.getUTCDate() + ((2 - date.getUTCDay() + 7) % 7));
      date.setUTCHours(9, 0, 0, 0);

      return date;
    };

    it('starts a weekly reminder on the day its rule names', async () => {
      const tuesday = nextTuesday();
      const { body } = await create({
        kind: 'reminder',
        title: 'standup',
        dueAt: tuesday.toISOString(),
        recurrence: 'FREQ=WEEKLY;BYDAY=MO',
      }).expect(201);

      const dueAt = new Date(body.dueAt);
      expect(dueAt.getUTCDay()).toBe(1);
      expect(dueAt.getUTCHours()).toBe(9);
      expect(dueAt.getTime()).toBeGreaterThan(tuesday.getTime());
    });

    it('starts a monthly reminder on the date its rule names', async () => {
      const start = new Date(Date.now() + HOUR);
      const monthday = new Date(start.getTime() + 5 * DAY).getUTCDate();
      const { body } = await create({
        kind: 'reminder',
        title: 'bayar cicilan',
        dueAt: start.toISOString(),
        recurrence: `FREQ=MONTHLY;BYMONTHDAY=${monthday}`,
      }).expect(201);

      const dueAt = new Date(body.dueAt);
      expect(dueAt.getUTCDate()).toBe(monthday);
      expect(dueAt.getUTCHours()).toBe(start.getUTCHours());
    });

    it('leaves a date the rule already agrees with alone', async () => {
      const dueAt = soon(2 * HOUR);
      const { body } = await create({
        kind: 'reminder',
        title: 'vitamin',
        dueAt,
        recurrence: 'FREQ=DAILY',
      }).expect(201);

      expect(body.dueAt).toBe(dueAt);
    });

    it('refuses a rule that ends before it can fire once', async () => {
      await create({
        kind: 'reminder',
        title: 'kesempitan',
        dueAt: soon(2 * DAY),
        recurrence: 'FREQ=DAILY',
        recurrenceUntil: soon(DAY),
      }).expect(400);
    });

    it('moves the date when an existing reminder turns weekly', async () => {
      const tuesday = nextTuesday();
      const { body } = await create({
        kind: 'reminder',
        title: 'standup',
        dueAt: tuesday.toISOString(),
      }).expect(201);

      const response = await api()
        .patch(`/api/v1/items/${body.id}`)
        .set('Cookie', auth)
        .send({ recurrence: 'FREQ=WEEKLY;BYDAY=MO' })
        .expect(200);

      expect(new Date(response.body.dueAt).getUTCDay()).toBe(1);
      expect(response.body.recurrence).toBe('FREQ=WEEKLY;BYDAY=MO');
    });

    /** "jangan diulang lagi, sekali aja" — a null rule leaves the one-off. */
    it('drops the repetition when the rule is cleared', async () => {
      const dueAt = soon(2 * HOUR);
      const { body } = await create({
        kind: 'reminder',
        title: 'vitamin',
        dueAt,
        recurrence: 'FREQ=DAILY',
      }).expect(201);

      const cleared = await api()
        .patch(`/api/v1/items/${body.id}`)
        .set('Cookie', auth)
        .send({ recurrence: null })
        .expect(200);

      expect(cleared.body.recurrence).toBeNull();
      expect(cleared.body.dueAt).toBe(dueAt);

      const done = await api()
        .post(`/api/v1/items/${body.id}/complete`)
        .set('Cookie', auth)
        .expect(200);

      expect(done.body.status).toBe('done');
    });
  });

  describe('plan quotas (F11 §2)', () => {
    it('stops at the daily reminder allowance and says when it returns', async () => {
      for (let index = 0; index < PLAN_LIMITS.free.remindersPerDay!; index += 1) {
        await create({
          kind: 'reminder',
          title: `r${index}`,
          dueAt: soon(),
        }).expect(201);
      }

      const response = await create({
        kind: 'reminder',
        title: 'satu lagi',
        dueAt: soon(),
      }).expect(403);
      expect(response.body.message).toContain('3 pengingat');
    });

    it('counts tasks on their own allowance, not the reminders one', async () => {
      for (let index = 0; index < PLAN_LIMITS.free.remindersPerDay!; index += 1) {
        await create({
          kind: 'reminder',
          title: `r${index}`,
          dueAt: soon(),
        }).expect(201);
      }

      // Running out of reminders must not cost the day's tasks.
      await create({ kind: 'task', title: 'tugas' }).expect(201);
    });

    it('caps tasks per day too, and events per calendar month', async () => {
      for (let index = 0; index < PLAN_LIMITS.free.tasksPerDay!; index += 1) {
        await create({ kind: 'task', title: `t${index}` }).expect(201);
      }
      await create({ kind: 'task', title: 'satu lagi' }).expect(403);

      for (let index = 0; index < PLAN_LIMITS.free.eventsPerMonth!; index += 1) {
        await create({
          kind: 'event',
          title: `e${index}`,
          dueAt: soon(),
          endsAt: new Date(Date.now() + 2 * HOUR).toISOString(),
        }).expect(201);
      }
      const response = await create({
        kind: 'event',
        title: 'satu lagi',
        dueAt: soon(),
        endsAt: new Date(Date.now() + 2 * HOUR).toISOString(),
      }).expect(403);
      expect(response.body.message).toContain('acara');
    });

    it('counts contacts as a stock, so deleting one frees the slot', async () => {
      const ids: string[] = [];
      for (let index = 0; index < PLAN_LIMITS.free.contacts!; index += 1) {
        const created = await create({
          kind: 'contact',
          title: `k${index}`,
        }).expect(201);
        ids.push(created.body.id);
      }

      await create({ kind: 'contact', title: 'satu lagi' }).expect(403);

      await api().delete(`/api/v1/items/${ids[0]}`).set('Cookie', auth).expect(204);

      await create({ kind: 'contact', title: 'satu lagi' }).expect(201);
    });

    it('keeps what a lapsed plan already created, and only stops new ones', async () => {
      const lapsed = await newUser('lapsed', {
        plan: 'trial',
        planExpiresAt: new Date(Date.now() + 7 * DAY),
      });
      const lapsedAuth = `${SESSION_COOKIE}=${sessions.mintToken(lapsed.id)}`;

      for (let index = 0; index < 6; index += 1) {
        await create(
          { kind: 'reminder', title: `r${index}`, dueAt: soon() },
          lapsedAuth,
        ).expect(201);
      }

      await dataSource
        .getRepository(User)
        .update(lapsed.id, { plan: 'free', planExpiresAt: null });

      const listed = await api()
        .get('/api/v1/items?kind=reminder')
        .set('Cookie', lapsedAuth)
        .expect(200);
      // Six reminders created on the trial survive the drop to free; only
      // creating a seventh is refused, and the daily counter is already spent.
      expect(listed.body.items).toHaveLength(6);
      await create(
        { kind: 'reminder', title: 'satu lagi', dueAt: soon() },
        lapsedAuth,
      ).expect(403);

      await dataSource.getRepository(User).delete(lapsed.id);
    });

    it('does not cap a trial', async () => {
      const pro = await newUser('pro', {
        plan: 'trial',
        planExpiresAt: new Date(Date.now() + 7 * DAY),
      });
      const proAuth = `${SESSION_COOKIE}=${sessions.mintToken(pro.id)}`;

      for (let index = 0; index < 11; index += 1) {
        await create(
          { kind: 'reminder', title: `r${index}`, dueAt: soon() },
          proAuth,
        ).expect(201);
      }

      await dataSource.getRepository(User).delete(pro.id);
    });
  });

  describe('listing', () => {
    beforeEach(async () => {
      await create({ kind: 'task', title: 'undated task', tags: ['kerja'] });
      await create({
        kind: 'reminder',
        title: 'bayar listrik',
        dueAt: soon(2 * HOUR),
      });
      await create({
        kind: 'reminder',
        title: 'bayar air',
        dueAt: soon(HOUR),
        tags: ['rumah'],
      });
    });

    it('puts dated items first, in the order they come due', async () => {
      const response = await api()
        .get('/api/v1/items')
        .set('Cookie', auth)
        .expect(200);

      expect(
        response.body.items.map((item: { title: string }) => item.title),
      ).toEqual(['bayar air', 'bayar listrik', 'undated task']);
      expect(response.body.total).toBe(3);
    });

    it('filters by kind, by tag and by text', async () => {
      const byKind = await api()
        .get('/api/v1/items?kind=task')
        .set('Cookie', auth)
        .expect(200);
      expect(byKind.body.total).toBe(1);

      const byTag = await api()
        .get('/api/v1/items?tags=rumah')
        .set('Cookie', auth)
        .expect(200);
      expect(byTag.body.items[0].title).toBe('bayar air');

      const byText = await api()
        .get('/api/v1/items?q=bayar')
        .set('Cookie', auth)
        .expect(200);
      expect(byText.body.total).toBe(2);
    });

    it('reports the total beyond the page it returns', async () => {
      const response = await api()
        .get('/api/v1/items?limit=2')
        .set('Cookie', auth)
        .expect(200);

      expect(response.body.items).toHaveLength(2);
      expect(response.body.total).toBe(3);
    });

    it('hides finished items unless they are asked for', async () => {
      const { body } = await api()
        .get('/api/v1/items?kind=task')
        .set('Cookie', auth);
      await api()
        .post(`/api/v1/items/${body.items[0].id}/complete`)
        .set('Cookie', auth);

      const open = await api().get('/api/v1/items').set('Cookie', auth);
      expect(open.status, JSON.stringify(open.body)).toBe(200);
      expect(open.body.total).toBe(2);

      const done = await api()
        .get('/api/v1/items?status=done')
        .set('Cookie', auth);
      expect(done.body.total).toBe(1);
    });

    it('shows nothing belonging to another account', async () => {
      const dimasAuth = `${SESSION_COOKIE}=${sessions.mintToken(dimas.id)}`;
      const response = await api()
        .get('/api/v1/items')
        .set('Cookie', dimasAuth)
        .expect(200);

      expect(response.body.total).toBe(0);
    });
  });

  describe('navigation counts', () => {
    /** Noon in Jakarta on the local day containing `now`, safely away from DST boundaries. */
    const jakartaNoon = (dayOffset = 0): Date => {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
      }).formatToParts(new Date());
      const value = (type: Intl.DateTimeFormatPartTypes) =>
        Number(parts.find((part) => part.type === type)?.value);

      return new Date(
        Date.UTC(
          value('year'),
          value('month') - 1,
          value('day') + dayOffset,
          5,
        ),
      );
    };

    it('returns open totals and resolves today in the account timezone', async () => {
      const repository = dataSource.getRepository(Item);
      await repository.save([
        repository.create({
          userId: rina.id,
          kind: 'reminder',
          title: 'pengingat hari ini',
          dueAt: jakartaNoon(),
        }),
        repository.create({
          userId: rina.id,
          kind: 'reminder',
          title: 'pengingat besok',
          dueAt: jakartaNoon(1),
        }),
        repository.create({
          userId: rina.id,
          kind: 'task',
          title: 'tugas hari ini',
          dueAt: jakartaNoon(),
        }),
        repository.create({
          userId: rina.id,
          kind: 'event',
          status: 'snoozed',
          title: 'acara yang ditunda ke hari ini',
          dueAt: jakartaNoon(1),
          endsAt: jakartaNoon(2),
          snoozedUntil: jakartaNoon(),
        }),
        repository.create({
          userId: rina.id,
          kind: 'reminder',
          status: 'done',
          title: 'selesai tidak dihitung',
          dueAt: jakartaNoon(),
        }),
        repository.create({
          userId: dimas.id,
          kind: 'task',
          title: 'milik akun lain',
          dueAt: jakartaNoon(),
        }),
      ]);

      const response = await api()
        .get('/api/v1/items/navigation-counts')
        .set('Cookie', auth)
        .expect(200);

      expect(response.body).toEqual({ today: 3, reminders: 2, tasks: 1 });
    });
  });

  describe('spanning a window', () => {
    /** A trip that starts before the window opens and ends after it closes. */
    const trip = () =>
      create({
        kind: 'event',
        title: 'workshop tiga hari',
        dueAt: soon(HOUR),
        endsAt: soon(4 * DAY),
        allDay: false,
      });

    it('leaves a running event out of a plain due-date window', async () => {
      await trip().expect(201);

      const response = await api()
        .get(
          `/api/v1/items?kind=event&dueAfter=${soon(2 * DAY)}&dueBefore=${soon(3 * DAY)}`,
        )
        .set('Cookie', auth)
        .expect(200);

      expect(response.body.total).toBe(0);
    });

    it('finds it once the window asks what runs through it', async () => {
      await trip().expect(201);

      const response = await api()
        .get(
          `/api/v1/items?kind=event&overlaps=true&dueAfter=${soon(2 * DAY)}&dueBefore=${soon(3 * DAY)}`,
        )
        .set('Cookie', auth)
        .expect(200);

      expect(response.body.items).toHaveLength(1);
      expect(response.body.items[0].title).toBe('workshop tiga hari');
    });

    it('still returns what merely starts inside the window', async () => {
      await create({
        kind: 'event',
        title: 'rapat singkat',
        dueAt: soon(2 * DAY + HOUR),
        endsAt: soon(2 * DAY + 2 * HOUR),
        allDay: false,
      }).expect(201);

      const response = await api()
        .get(
          `/api/v1/items?kind=event&overlaps=true&dueAfter=${soon(2 * DAY)}&dueBefore=${soon(3 * DAY)}`,
        )
        .set('Cookie', auth)
        .expect(200);

      expect(response.body.items).toHaveLength(1);
      expect(response.body.items[0].title).toBe('rapat singkat');
    });

    it('excludes an event that finished before the window opened', async () => {
      await trip().expect(201);

      const response = await api()
        .get(
          `/api/v1/items?kind=event&overlaps=true&dueAfter=${soon(5 * DAY)}&dueBefore=${soon(6 * DAY)}`,
        )
        .set('Cookie', auth)
        .expect(200);

      expect(response.body.total).toBe(0);
    });
  });

  describe('tags', () => {
    it('counts the tags this account uses, most used first', async () => {
      await create({ kind: 'task', title: 'a', tags: ['kerja', 'desain'] });
      await create({ kind: 'task', title: 'b', tags: ['kerja'] });
      await create({
        kind: 'event',
        title: 'c',
        dueAt: soon(HOUR),
        endsAt: soon(2 * HOUR),
        tags: ['pribadi'],
      });

      const response = await api()
        .get('/api/v1/items/tags')
        .set('Cookie', auth)
        .expect(200);

      expect(response.body.tags).toEqual([
        { tag: 'kerja', count: 2 },
        { tag: 'desain', count: 1 },
        { tag: 'pribadi', count: 1 },
      ]);
    });

    it('narrows to one kind when asked', async () => {
      await create({ kind: 'task', title: 'a', tags: ['kerja'] });
      await create({
        kind: 'event',
        title: 'c',
        dueAt: soon(HOUR),
        endsAt: soon(2 * HOUR),
        tags: ['pribadi'],
      });

      const response = await api()
        .get('/api/v1/items/tags?kind=event')
        .set('Cookie', auth)
        .expect(200);

      expect(response.body.tags).toEqual([{ tag: 'pribadi', count: 1 }]);
    });

    it('shows nothing belonging to another account', async () => {
      await create({ kind: 'task', title: 'a', tags: ['kerja'] });

      const response = await api()
        .get('/api/v1/items/tags')
        .set('Cookie', `${SESSION_COOKIE}=${sessions.mintToken(dimas.id)}`)
        .expect(200);

      expect(response.body.tags).toEqual([]);
    });
  });

  describe('changing', () => {
    it('updates an event interval and all-day state together', async () => {
      const { body } = await create({
        kind: 'event',
        title: 'lokakarya',
        dueAt: soon(2 * HOUR),
        endsAt: soon(3 * HOUR),
      }).expect(201);
      const dueAt = soon(4 * HOUR);
      const endsAt = soon(6 * HOUR);

      const response = await api()
        .patch(`/api/v1/items/${body.id}`)
        .set('Cookie', auth)
        .send({ dueAt, endsAt, allDay: true })
        .expect(200);

      expect(response.body).toMatchObject({ dueAt, endsAt, allDay: true });
    });

    it('keeps an event unchanged when its new end is before its start', async () => {
      const dueAt = soon(2 * HOUR);
      const endsAt = soon(3 * HOUR);
      const { body } = await create({
        kind: 'event',
        title: 'rapat',
        dueAt,
        endsAt,
      }).expect(201);

      await api()
        .patch(`/api/v1/items/${body.id}`)
        .set('Cookie', auth)
        .send({ endsAt: soon(HOUR) })
        .expect(400);
      const after = await api()
        .get(`/api/v1/items/${body.id}`)
        .set('Cookie', auth)
        .expect(200);
      expect(after.body).toMatchObject({ dueAt, endsAt });
    });
    it('advances a snoozed reminder and clears its previous delivery state', async () => {
      const { body } = await create({
        kind: 'reminder',
        title: 'lebih awal',
        dueAt: soon(2 * HOUR),
        recurrence: 'FREQ=DAILY',
      });
      await api()
        .post(`/api/v1/items/${body.id}/snooze`)
        .set('Cookie', auth)
        .send({ until: soon(4 * HOUR) })
        .expect(200);
      await dataSource
        .getRepository(Item)
        .update(body.id, { notifiedAt: new Date() });
      const dueAt = soon(HOUR);
      const response = await api()
        .patch(`/api/v1/items/${body.id}`)
        .set('Cookie', auth)
        .send({ dueAt })
        .expect(200);
      expect(response.body).toMatchObject({
        status: 'active',
        dueAt,
        snoozedUntil: null,
        recurrence: 'FREQ=DAILY',
      });
      const row = await dataSource
        .getRepository(Item)
        .findOneByOrFail({ id: body.id });
      expect(row.notifiedAt).toBeNull();
    });

    it('rejects advancing into the past without changing the reminder', async () => {
      const dueAt = soon(HOUR);
      const { body } = await create({
        kind: 'reminder',
        title: 'tetap nanti',
        dueAt,
      });
      await api()
        .patch(`/api/v1/items/${body.id}`)
        .set('Cookie', auth)
        .send({ dueAt: soon(-HOUR) })
        .expect(400);
      const after = await api()
        .get(`/api/v1/items/${body.id}`)
        .set('Cookie', auth)
        .expect(200);
      expect(after.body.dueAt).toBe(dueAt);
    });
    it('turns a contact into a task without moving the row', async () => {
      const { body } = await create({
        kind: 'contact',
        title: 'hubungi Rina',
      });

      const updated = await api()
        .patch(`/api/v1/items/${body.id}`)
        .set('Cookie', auth)
        .send({ kind: 'task', priority: 2 })
        .expect(200);

      expect(updated.body).toMatchObject({
        id: body.id,
        kind: 'task',
        priority: 2,
      });
    });

    it('answers 404 for another account item, not 403', async () => {
      const { body } = await create({ kind: 'task', title: 'punya rina' });
      const dimasAuth = `${SESSION_COOKIE}=${sessions.mintToken(dimas.id)}`;

      await api()
        .patch(`/api/v1/items/${body.id}`)
        .set('Cookie', dimasAuth)
        .send({ title: 'dibajak' })
        .expect(404);
    });
  });

  describe('completing', () => {
    it('records when it was finished', async () => {
      const { body } = await create({ kind: 'task', title: 'kirim invoice' });
      const done = await api()
        .post(`/api/v1/items/${body.id}/complete`)
        .set('Cookie', auth)
        .expect(200);

      expect(done.body.status).toBe('done');
      expect(done.body.completedAt).not.toBeNull();
    });

    /** F03 §7: two devices pressing done at once. The second is not an error. */
    it('is idempotent', async () => {
      const { body } = await create({ kind: 'task', title: 'dua kali' });
      const first = await api()
        .post(`/api/v1/items/${body.id}/complete`)
        .set('Cookie', auth);
      const second = await api()
        .post(`/api/v1/items/${body.id}/complete`)
        .set('Cookie', auth)
        .expect(200);

      expect(second.body.completedAt).toBe(first.body.completedAt);
    });

    /**
     * F03 §5: the next occurrence is scheduled, and this month's completion
     * still shows up in the history.
     */
    it('rolls a recurring reminder forward and keeps the finished occurrence', async () => {
      const dueAt = soon(HOUR);
      const { body } = await create({
        kind: 'reminder',
        title: 'bayar kos',
        dueAt,
        recurrence: 'FREQ=MONTHLY',
      });

      const rolled = await api()
        .post(`/api/v1/items/${body.id}/complete`)
        .set('Cookie', auth)
        .expect(200);

      expect(rolled.body.id).toBe(body.id);
      expect(rolled.body.status).toBe('active');
      expect(Date.parse(rolled.body.dueAt)).toBeGreaterThan(Date.parse(dueAt));

      const history = await api()
        .get('/api/v1/items?status=done')
        .set('Cookie', auth);
      expect(history.body.total).toBe(1);
      expect(history.body.items[0]).toMatchObject({
        title: 'bayar kos',
        dueAt,
        createdBy: 'system',
      });
    });

    it('closes a recurring reminder once its rule runs out', async () => {
      const { body } = await create({
        kind: 'reminder',
        title: 'tiga hari saja',
        dueAt: soon(HOUR),
        recurrence: 'FREQ=DAILY;COUNT=1',
      });

      const done = await api()
        .post(`/api/v1/items/${body.id}/complete`)
        .set('Cookie', auth);
      expect(done.body.status).toBe('done');
    });
  });

  describe('snoozing', () => {
    it('moves the same row rather than making a new one', async () => {
      const { body } = await create({
        kind: 'reminder',
        title: 'nanti',
        dueAt: soon(),
      });
      const until = soon(3 * HOUR);

      const snoozed = await api()
        .post(`/api/v1/items/${body.id}/snooze`)
        .set('Cookie', auth)
        .send({ until })
        .expect(200);

      expect(snoozed.body).toMatchObject({
        id: body.id,
        status: 'snoozed',
        snoozedUntil: until,
      });

      const all = await api().get('/api/v1/items').set('Cookie', auth);
      expect(all.body.total).toBe(1);
    });

    it('refuses a snooze into the past', async () => {
      const { body } = await create({
        kind: 'reminder',
        title: 'nanti',
        dueAt: soon(),
      });

      await api()
        .post(`/api/v1/items/${body.id}/snooze`)
        .set('Cookie', auth)
        .send({ until: soon(-HOUR) })
        .expect(400);
    });
  });

  describe('deleting', () => {
    it('hides the item but keeps the row, and can put it back', async () => {
      const { body } = await create({ kind: 'task', title: 'salah bikin' });

      await api()
        .delete(`/api/v1/items/${body.id}`)
        .set('Cookie', auth)
        .expect(204);
      await api()
        .get(`/api/v1/items/${body.id}`)
        .set('Cookie', auth)
        .expect(404);

      const [row] = await dataSource.query<{ deleted_at: Date | null }[]>(
        'SELECT deleted_at FROM items WHERE id = $1',
        [body.id],
      );
      expect(row.deleted_at).not.toBeNull();

      await api()
        .post(`/api/v1/items/${body.id}/restore`)
        .set('Cookie', auth)
        .expect(204);
      await api()
        .get(`/api/v1/items/${body.id}`)
        .set('Cookie', auth)
        .expect(200);
    });
  });

  describe('bulk actions', () => {
    it('completes many at once and skips ids that are not the caller own', async () => {
      const mine = await Promise.all([
        create({ kind: 'task', title: 'a' }),
        create({ kind: 'task', title: 'b' }),
      ]);
      const theirs = await dataSource
        .getRepository(Item)
        .save(
          dataSource
            .getRepository(Item)
            .create({ userId: dimas.id, kind: 'task', title: 'c' }),
        );

      const response = await api()
        .post('/api/v1/items/bulk')
        .set('Cookie', auth)
        .send({
          ids: [...mine.map((r) => r.body.id), theirs.id],
          action: 'complete',
        })
        .expect(200);

      expect(response.body.affected).toBe(2);
      expect(
        (
          await dataSource
            .getRepository(Item)
            .findOneByOrFail({ id: theirs.id })
        ).status,
      ).toBe('active');
    });

    it('reprioritises many at once', async () => {
      const { body } = await create({ kind: 'task', title: 'a' });

      await api()
        .post('/api/v1/items/bulk')
        .set('Cookie', auth)
        .send({ ids: [body.id], action: 'priority', priority: 1 })
        .expect(200);

      const after = await api()
        .get(`/api/v1/items/${body.id}`)
        .set('Cookie', auth);
      expect(after.body.priority).toBe(1);
    });

    it('refuses a priority action with no priority', async () => {
      await api()
        .post('/api/v1/items/bulk')
        .set('Cookie', auth)
        .send({ ids: [randomUUID()], action: 'priority' })
        .expect(400);
    });
  });

  describe('task board', () => {
    it('moves and orders task cards atomically', async () => {
      const first = await create({ kind: 'task', title: 'pertama' });
      const second = await create({ kind: 'task', title: 'kedua' });

      const response = await api()
        .patch('/api/v1/items/tasks/board')
        .set('Cookie', auth)
        .send({
          tasks: [
            { id: second.body.id, status: 'in_progress', sortOrder: 0 },
            { id: first.body.id, status: 'active', sortOrder: 0 },
          ],
        })
        .expect(200);

      expect(response.body.affected).toBe(2);
      const board = await api()
        .get('/api/v1/items?kind=task&status=active,in_progress,done')
        .set('Cookie', auth)
        .expect(200);
      expect(board.body.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: first.body.id,
            status: 'active',
            sortOrder: 0,
          }),
          expect.objectContaining({
            id: second.body.id,
            status: 'in_progress',
            sortOrder: 0,
          }),
        ]),
      );

      await api()
        .patch('/api/v1/items/tasks/board')
        .set('Cookie', auth)
        .send({
          tasks: [{ id: second.body.id, status: 'done', sortOrder: 0 }],
        })
        .expect(200);
      const done = await api()
        .get(`/api/v1/items/${second.body.id}`)
        .set('Cookie', auth)
        .expect(200);
      expect(done.body.completedAt).not.toBeNull();
    });

    it('rejects the whole board when one id is not an owned task', async () => {
      const mine = await create({ kind: 'task', title: 'tetap' });
      const theirs = await dataSource
        .getRepository(Item)
        .save(
          dataSource
            .getRepository(Item)
            .create({
              userId: dimas.id,
              kind: 'task',
              title: 'bukan milik rina',
            }),
        );

      await api()
        .patch('/api/v1/items/tasks/board')
        .set('Cookie', auth)
        .send({
          tasks: [
            { id: mine.body.id, status: 'in_progress', sortOrder: 0 },
            { id: theirs.id, status: 'done', sortOrder: 0 },
          ],
        })
        .expect(400);

      const unchanged = await api()
        .get(`/api/v1/items/${mine.body.id}`)
        .set('Cookie', auth)
        .expect(200);
      expect(unchanged.body.status).toBe('active');
    });
  });
});
