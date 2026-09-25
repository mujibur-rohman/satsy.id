import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { Attachment, Folder, User } from '../src/database/entities/index.js';
import {
  SESSION_COOKIE,
  SessionService,
} from '../src/modules/auth/session.service.js';
import { ObjectStorage } from '../src/modules/attachments/object-storage.js';

class FakeStorage extends ObjectStorage {
  removed: string[] = [];
  get isConfigured() {
    return true;
  }
  async put() {}
  async get() {
    return Buffer.alloc(0);
  }
  async signedUrl(key: string, ttlSeconds: number) {
    return `https://bucket.test/${key}?expires=${ttlSeconds}`;
  }
  async signedPutUrl(key: string) {
    return { url: `https://bucket.test/${key}?upload=1`, headers: {} };
  }
  async stat() {
    return null;
  }
  async copy() {}
  async remove(key: string) {
    this.removed.push(key);
  }
}

describe('File manager (e2e)', () => {
  let moduleFixture: TestingModule;
  let app: INestApplication;
  let dataSource: DataSource;
  let sessions: SessionService;
  let storage: FakeStorage;
  let rina: User;
  let dimas: User;
  let auth: string;
  let created: string[] = [];

  const api = () => request(app.getHttpServer());

  /** Paid, because every route here is behind the file capability of F11 §2. */
  const newUser = async (name: string): Promise<User> => {
    const users = dataSource.getRepository(User);
    const user = await users.save(
      users.create({
        googleSub: `test-${randomUUID()}`,
        email: `${name}@example.test`,
        plan: 'pro',
      }),
    );
    created.push(user.id);

    return user;
  };

  const attach = (owner: User, patch: Partial<Attachment> = {}) =>
    dataSource.getRepository(Attachment).save(
      dataSource.getRepository(Attachment).create({
        userId: owner.id,
        filename: 'berkas.pdf',
        mimeType: 'application/pdf',
        sizeBytes: '1000',
        storageKey: `attachments/${owner.id}/${randomUUID()}.pdf`,
        extractionStatus: 'done',
        ...patch,
      }),
    );

  const listFolders = async (): Promise<
    { id: string; name: string; systemKind: string | null; parentId: string | null }[]
  > => {
    const { body } = await api()
      .get('/api/v1/folders')
      .set('Cookie', auth)
      .expect(200);

    return body.folders;
  };

  const systemFolder = async (kind: string): Promise<string> => {
    const folders = await listFolders();

    return folders.find((folder) => folder.systemKind === kind)!.id;
  };

  const makeFolder = async (
    name: string,
    parentId?: string,
  ): Promise<string> => {
    const { body } = await api()
      .post('/api/v1/folders')
      .set('Cookie', auth)
      .send({ name, ...(parentId ? { parentId } : {}) })
      .expect(201);

    return body.id;
  };

  beforeAll(async () => {
    storage = new FakeStorage();
    moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ObjectStorage)
      .useValue(storage)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    dataSource = moduleFixture.get(DataSource);
    sessions = moduleFixture.get(SessionService);
  });

  beforeEach(async () => {
    created = [];
    storage.removed = [];
    rina = await newUser('rina');
    dimas = await newUser('dimas');
    auth = `${SESSION_COOKIE}=${sessions.mintToken(rina.id)}`;
  });

  afterEach(async () => {
    await dataSource.getRepository(User).delete(created);
  });

  afterAll(async () => {
    await app.close();
    await moduleFixture.close();
  });

  describe('the four folders that are always there', () => {
    it('creates them on first look and never a second set', async () => {
      const first = await listFolders();

      expect(
        first.map((folder) => folder.systemKind).filter(Boolean).sort(),
      ).toEqual(['audio', 'document', 'image', 'link']);
      expect(first.every((folder) => folder.parentId === null)).toBe(true);

      const second = await listFolders();

      expect(second).toHaveLength(first.length);
    });

    it('refuses to be renamed, moved, or thrown away', async () => {
      const documents = await systemFolder('document');
      const own = await makeFolder('Kontrak');

      await api()
        .patch(`/api/v1/folders/${documents}`)
        .set('Cookie', auth)
        .send({ name: 'Berkas' })
        .expect(400);
      await api()
        .patch(`/api/v1/folders/${documents}`)
        .set('Cookie', auth)
        .send({ parentId: own })
        .expect(400);
      await api()
        .delete(`/api/v1/folders/${documents}`)
        .set('Cookie', auth)
        .expect(400);
    });
  });

  describe('POST /folders', () => {
    it('nests a folder and refuses a duplicate name beside it', async () => {
      const documents = await systemFolder('document');
      const contracts = await makeFolder('Kontrak', documents);

      const folders = await listFolders();

      expect(
        folders.find((folder) => folder.id === contracts)?.parentId,
      ).toBe(documents);

      // Case is not the difference a person means by two folders.
      await api()
        .post('/api/v1/folders')
        .set('Cookie', auth)
        .send({ name: 'kontrak', parentId: documents })
        .expect(400);

      // The same name one level up is a different place, so it is fine.
      await api()
        .post('/api/v1/folders')
        .set('Cookie', auth)
        .send({ name: 'Kontrak' })
        .expect(201);
    });

    it('is a 404 for a parent that belongs to somebody else', async () => {
      const theirs = await dataSource.getRepository(Folder).save({
        userId: dimas.id,
        name: 'Rahasia',
        parentId: null,
        systemKind: null,
      });

      await api()
        .post('/api/v1/folders')
        .set('Cookie', auth)
        .send({ name: 'Milikku', parentId: theirs.id })
        .expect(404);
    });
  });

  describe('PATCH /folders/:id', () => {
    it('refuses to move a folder inside its own subtree', async () => {
      const parent = await makeFolder('Klien');
      const child = await makeFolder('2026', parent);

      await api()
        .patch(`/api/v1/folders/${parent}`)
        .set('Cookie', auth)
        .send({ parentId: child })
        .expect(400);
      await api()
        .patch(`/api/v1/folders/${parent}`)
        .set('Cookie', auth)
        .send({ parentId: parent })
        .expect(400);
    });
  });

  describe('files inside folders', () => {
    it('lists one folder at a time, and everything when asked for nothing', async () => {
      const documents = await systemFolder('document');
      const contracts = await makeFolder('Kontrak', documents);
      const filed = await attach(rina, {
        filename: 'kontrak.pdf',
        folderId: contracts,
      });
      await attach(rina, { filename: 'lepas.pdf' });

      const inFolder = await api()
        .get(`/api/v1/attachments?folderId=${contracts}`)
        .set('Cookie', auth)
        .expect(200);

      expect(inFolder.body.total).toBe(1);
      expect(inFolder.body.attachments[0]).toMatchObject({
        id: filed.id,
        folderId: contracts,
      });

      const everything = await api()
        .get('/api/v1/attachments')
        .set('Cookie', auth)
        .expect(200);

      expect(everything.body.total).toBe(2);
    });

    it('moves a selection in one call, and refuses a folder that is not yours', async () => {
      const contracts = await makeFolder('Kontrak');
      const one = await attach(rina);
      const two = await attach(rina);
      const theirs = await dataSource.getRepository(Folder).save({
        userId: dimas.id,
        name: 'Rahasia',
        parentId: null,
        systemKind: null,
      });

      const { body } = await api()
        .post('/api/v1/attachments/move')
        .set('Cookie', auth)
        .send({ ids: [one.id, two.id], folderId: contracts })
        .expect(201);

      expect(body.moved).toBe(2);

      await api()
        .post('/api/v1/attachments/move')
        .set('Cookie', auth)
        .send({ ids: [one.id], folderId: theirs.id })
        .expect(404);
    });

    it('renames a file without touching what satsy read out of it', async () => {
      const file = await attach(rina, {
        filename: 'IMG_0042.pdf',
        extractedText: 'Pasal 1. Vendor menyediakan katering harian.',
      });

      const { body } = await api()
        .patch(`/api/v1/attachments/${file.id}`)
        .set('Cookie', auth)
        .send({ filename: 'Kontrak katering.pdf' })
        .expect(200);

      expect(body.filename).toBe('Kontrak katering.pdf');
      expect(body.excerpt).toContain('katering harian');
    });
  });

  describe('the trash', () => {
    it('takes a folder with its contents and gives both back together', async () => {
      const parent = await makeFolder('Klien');
      const child = await makeFolder('2026', parent);
      const file = await attach(rina, { folderId: child });

      await api()
        .delete(`/api/v1/folders/${parent}`)
        .set('Cookie', auth)
        .expect(204);

      expect(await listFolders()).toHaveLength(4);
      const gone = await api()
        .get('/api/v1/attachments')
        .set('Cookie', auth)
        .expect(200);
      expect(gone.body.total).toBe(0);

      // Only the folder that was thrown away is offered back, not the subtree
      // that came with it.
      const trash = await api()
        .get('/api/v1/folders?trashed=true')
        .set('Cookie', auth)
        .expect(200);
      expect(trash.body.folders.map((folder: Folder) => folder.id)).toEqual([
        parent,
      ]);

      await api()
        .post(`/api/v1/folders/${parent}/restore`)
        .set('Cookie', auth)
        .expect(204);

      expect(await listFolders()).toHaveLength(6);
      const back = await api()
        .get(`/api/v1/attachments?folderId=${child}`)
        .set('Cookie', auth)
        .expect(200);
      expect(back.body.attachments[0].id).toBe(file.id);
    });

    it('keeps the bytes of a file another row still points at', async () => {
      const sha = randomUUID().replace(/-/g, '');
      const key = `attachments/${rina.id}/${sha}.pdf`;
      const first = await attach(rina, { sha256: sha, storageKey: key });
      await attach(rina, { sha256: sha, storageKey: key });

      await api()
        .delete(`/api/v1/attachments/${first.id}/permanent`)
        .set('Cookie', auth)
        .expect(204);

      expect(storage.removed).toEqual([]);
    });

    it('removes the bytes when the last row pointing at them goes', async () => {
      const file = await attach(rina, { sha256: null });

      await api()
        .delete(`/api/v1/attachments/${file.id}`)
        .set('Cookie', auth)
        .expect(204);
      await api()
        .delete(`/api/v1/attachments/${file.id}/permanent`)
        .set('Cookie', auth)
        .expect(204);

      expect(storage.removed).toEqual([file.storageKey]);
    });
  });

  describe('share links', () => {
    it('opens a file to anybody holding the link, and closes it on revoke', async () => {
      const file = await attach(rina, { filename: 'menu.pdf' });

      const { body: link } = await api()
        .post(`/api/v1/attachments/${file.id}/share`)
        .set('Cookie', auth)
        .expect(201);

      expect(link.url).toContain('/f/');

      const token = link.url.split('/f/')[1];

      // No cookie at all: the link is the whole of the permission.
      const shared = await api()
        .get(`/api/v1/attachments/shared/${token}`)
        .expect(200);
      expect(shared.body).toMatchObject({
        filename: 'menu.pdf',
        kind: 'document',
      });

      const download = await api()
        .get(`/api/v1/attachments/shared/${token}/url`)
        .expect(200);
      expect(download.body.url).toContain(file.storageKey);

      await api()
        .delete(`/api/v1/attachments/${file.id}/share`)
        .set('Cookie', auth)
        .expect(200);

      await api().get(`/api/v1/attachments/shared/${token}`).expect(404);
    });

    it('has nothing to share for a link, which has no file behind it', async () => {
      const link = await attach(rina, {
        filename: 'satsy.id',
        mimeType: 'text/uri-list',
        channelMediaId: 'https://satsy.id/harga',
        storageKey: null,
        sizeBytes: '0',
      });

      await api()
        .post(`/api/v1/attachments/${link.id}/share`)
        .set('Cookie', auth)
        .expect(400);
    });
  });

  describe('uploading from the dashboard', () => {
    it('files an upload into the folder for its kind when none is named', async () => {
      const { body } = await api()
        .post('/api/v1/attachments/upload')
        .set('Cookie', auth)
        .attach('file', Buffer.from('halo'), {
          filename: 'catatan.txt',
          contentType: 'text/plain',
        })
        .expect(201);

      expect(body).toMatchObject({
        filename: 'catatan.txt',
        kind: 'document',
        // Stored, not read: reading is what the monthly allowance pays for.
        extractionStatus: 'skipped',
        extractionError: null,
        downloadable: true,
      });
      expect(body.folderId).toBe(await systemFolder('document'));
    });

    it('puts an upload where it was dropped', async () => {
      const contracts = await makeFolder('Kontrak');

      const { body } = await api()
        .post('/api/v1/attachments/upload')
        .set('Cookie', auth)
        .field('folderId', contracts)
        .attach('file', Buffer.from('halo'), {
          filename: 'kontrak.pdf',
          contentType: 'application/pdf',
        })
        .expect(201);

      expect(body.folderId).toBe(contracts);
    });

    it('lets a free account upload into its 50 MB', async () => {
      await dataSource
        .getRepository(User)
        .update({ id: rina.id }, { plan: 'free' });

      await api()
        .post('/api/v1/attachments/upload')
        .set('Cookie', auth)
        .attach('file', Buffer.from('halo'), {
          filename: 'catatan.txt',
          contentType: 'text/plain',
        })
        .expect(201);
    });
  });
});
