import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { Attachment, Memory, User } from '../src/database/entities/index.js';
import {
  SESSION_COOKIE,
  SessionService,
} from '../src/modules/auth/session.service.js';
import { ObjectStorage } from '../src/modules/attachments/object-storage.js';
import { Embedder } from '../src/modules/memories/embedder.js';
import { EMBEDDING_DIMENSIONS } from '../src/database/entities/index.js';

class FakeStorage extends ObjectStorage {
  configured = true;
  get isConfigured() {
    return this.configured;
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
  async remove() {}
}

/** One dimension per word, like memories.e2e-spec.ts. */
class WordEmbedder extends Embedder {
  get isConfigured() {
    return true;
  }
  async embed(text: string): Promise<number[]> {
    const vector = Array.from<number>({ length: EMBEDDING_DIMENSIONS }).fill(0);

    for (const word of text.toLowerCase().split(/\W+/u).filter(Boolean)) {
      let hash = 0;

      for (const character of word) {
        hash = (hash * 31 + character.charCodeAt(0)) % EMBEDDING_DIMENSIONS;
      }

      vector[hash] += 1;
    }

    return vector;
  }
}

describe('Files and search (e2e)', () => {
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

  const newUser = async (name: string): Promise<User> => {
    const users = dataSource.getRepository(User);
    const user = await users.save(
      users.create({
        googleSub: `test-${randomUUID()}`,
        email: `${name}@example.test`,
      }),
    );
    created.push(user.id);

    return user;
  };

  const attach = (owner: User, patch: Partial<Attachment>) =>
    dataSource.getRepository(Attachment).save(
      dataSource.getRepository(Attachment).create({
        userId: owner.id,
        filename: 'berkas',
        mimeType: 'application/pdf',
        sizeBytes: '1000',
        extractionStatus: 'done',
        ...patch,
      }),
    );

  beforeAll(async () => {
    storage = new FakeStorage();
    moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ObjectStorage)
      .useValue(storage)
      .overrideProvider(Embedder)
      .useClass(WordEmbedder)
      .compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    dataSource = moduleFixture.get(DataSource);
    sessions = moduleFixture.get(SessionService);
  });

  beforeEach(async () => {
    created = [];
    storage.configured = true;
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

  describe('GET /attachments', () => {
    it('lists what a user sent, newest first, and never anybody else’s', async () => {
      await attach(rina, {
        filename: 'kontrak.pdf',
        storageKey: 'attachments/rina/a.pdf',
        extractedText: 'Pasal 1. Vendor menyediakan katering harian.',
        description: 'Kontrak katering harian untuk kantor.',
        detectedType: 'contract',
        sourceCaption: 'simpan kontrak vendor ini',
      });
      await attach(rina, {
        filename: 'voice.ogg',
        mimeType: 'audio/ogg',
        durationSeconds: 15,
        storageKey: 'attachments/rina/b.ogg',
        extractedText: 'ingetin besok telpon dokter',
      });
      await attach(dimas, { filename: 'rahasia.pdf' });

      const { body } = await api()
        .get('/api/v1/attachments')
        .set('Cookie', auth)
        .expect(200);

      expect(body.total).toBe(2);
      expect(
        body.attachments.map((row: { filename: string }) => row.filename),
      ).toEqual(['voice.ogg', 'kontrak.pdf']);
      expect(body.attachments[0]).toMatchObject({
        kind: 'audio',
        durationSeconds: 15,
        downloadable: true,
        excerpt: 'ingetin besok telpon dokter',
        truncated: false,
      });
      expect(body.attachments[1]).toMatchObject({
        description: 'Kontrak katering harian untuk kantor.',
        detectedType: 'contract',
        sourceCaption: 'simpan kontrak vendor ini',
      });
    });

    it('filters by what the thing is, and sorts by size', async () => {
      await attach(rina, { filename: 'kecil.pdf', sizeBytes: '100' });
      await attach(rina, { filename: 'besar.pdf', sizeBytes: '900000' });
      await attach(rina, {
        filename: 'satsy.id',
        mimeType: 'text/uri-list',
        channelMediaId: 'https://satsy.id/harga',
        sizeBytes: '0',
        extractedText: 'Harga satsy — Rp29.000 sebulan',
      });

      const documents = await api()
        .get('/api/v1/attachments?kind=document&sort=largest')
        .set('Cookie', auth)
        .expect(200);
      expect(
        documents.body.attachments.map(
          (row: { filename: string }) => row.filename,
        ),
      ).toEqual(['besar.pdf', 'kecil.pdf']);

      const links = await api()
        .get('/api/v1/attachments?kind=link')
        .set('Cookie', auth)
        .expect(200);
      expect(links.body.attachments).toHaveLength(1);
      expect(links.body.attachments[0]).toMatchObject({
        kind: 'link',
        url: 'https://satsy.id/harga',
        downloadable: false,
      });
    });

    it('shows a refused file with the reason it was refused', async () => {
      await attach(rina, {
        filename: 'panjang.ogg',
        mimeType: 'audio/ogg',
        extractionStatus: 'skipped',
        extractionError: 'too_long',
        extractedText: null,
      });

      const { body } = await api()
        .get('/api/v1/attachments')
        .set('Cookie', auth)
        .expect(200);

      expect(body.attachments[0]).toMatchObject({
        extractionStatus: 'skipped',
        extractionError: 'too_long',
        excerpt: null,
        downloadable: false,
      });
    });

    it('refuses an anonymous caller', async () => {
      await api().get('/api/v1/attachments').expect(401);
    });
  });

  describe('GET /attachments/:id/url', () => {
    it('signs a short-lived link for the owner', async () => {
      const attachment = await attach(rina, {
        storageKey: 'attachments/rina/kontrak.pdf',
      });

      const { body } = await api()
        .get(`/api/v1/attachments/${attachment.id}/url`)
        .set('Cookie', auth)
        .expect(200);

      expect(body.url).toContain('attachments/rina/kontrak.pdf');
      expect(new Date(body.expiresAt).getTime()).toBeGreaterThan(Date.now());
    });

    it('is a 404 for another account’s file, not a 403', async () => {
      const attachment = await attach(dimas, {
        storageKey: 'attachments/dimas/rahasia.pdf',
      });

      await api()
        .get(`/api/v1/attachments/${attachment.id}/url`)
        .set('Cookie', auth)
        .expect(404);
    });

    it('is a 404 for a file that was never stored', async () => {
      const attachment = await attach(rina, {
        storageKey: null,
        extractionStatus: 'skipped',
        extractionError: 'energy',
      });

      await api()
        .get(`/api/v1/attachments/${attachment.id}/url`)
        .set('Cookie', auth)
        .expect(404);
    });

    it('is a 404 when this server has no bucket at all', async () => {
      storage.configured = false;
      const attachment = await attach(rina, {
        storageKey: 'attachments/x.pdf',
      });

      await api()
        .get(`/api/v1/attachments/${attachment.id}/url`)
        .set('Cookie', auth)
        .expect(404);
    });
  });

  describe('GET /memories/search', () => {
    const remember = async (
      owner: User,
      content: string,
      tags: string[] = [],
    ) => {
      const memories = dataSource.getRepository(Memory);
      const memory = await memories.save(
        memories.create({
          userId: owner.id,
          content,
          kind: 'document_chunk',
          importance: 3,
          tags,
        }),
      );
      const embedder = new WordEmbedder();
      await dataSource.query(
        'UPDATE memories SET embedding = $1::vector WHERE id = $2',
        [`[${(await embedder.embed(content)).join(',')}]`, memory.id],
      );

      return memory;
    };

    it('finds a document chunk by what it says, with where it came from', async () => {
      const attachment = await attach(rina, { filename: 'kontrak.pdf' });
      await remember(
        rina,
        '[kontrak.pdf · bagian 1/3] Vendor menyediakan katering harian untuk kantor pusat.',
        ['kontrak.pdf'],
      );
      await dataSource.query(
        'UPDATE memories SET source_attachment_id = $1 WHERE user_id = $2',
        [attachment.id, rina.id],
      );
      await remember(rina, 'Password wifi kantor adalah rahasia123.');

      const { body } = await api()
        .get('/api/v1/memories/search?q=katering%20kantor')
        .set('Cookie', auth)
        .expect(200);

      expect(body.query).toBe('katering kantor');
      expect(body.hits[0]).toMatchObject({
        kind: 'document_chunk',
        tags: ['kontrak.pdf'],
        sourceAttachmentId: attachment.id,
      });
      expect(body.hits[0].content).toContain('katering harian');
      expect(body.hits[0].score).toBeGreaterThan(0);
    });

    it('never reaches into another account', async () => {
      await remember(dimas, 'Nomor rekening rahasia milik Dimas.');

      const { body } = await api()
        .get('/api/v1/memories/search?q=rekening')
        .set('Cookie', auth)
        .expect(200);

      expect(body.hits).toEqual([]);
    });

    it('refuses a search with nothing in it', async () => {
      await api()
        .get('/api/v1/memories/search')
        .set('Cookie', auth)
        .expect(400);
      await api()
        .get('/api/v1/memories/search?q=%20%20')
        .set('Cookie', auth)
        .expect(400);
    });
  });
});
