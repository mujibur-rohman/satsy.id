import { randomUUID } from 'node:crypto';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { configuration } from '../src/config/configuration.js';
import { validateEnv } from '../src/config/env.validation.js';
import {
  EMBEDDING_DIMENSIONS,
  Memory,
  User,
} from '../src/database/entities/index.js';
import { DatabaseModule } from '../src/database/database.module.js';
import { Embedder } from '../src/modules/memories/embedder.js';
import { PLAN_LIMITS } from '../src/modules/users/plan.js';
import { MemoriesModule } from '../src/modules/memories/memories.module.js';
import { MemoriesService } from '../src/modules/memories/memories.service.js';

/**
 * A deterministic stand-in for the embedding model.
 *
 * Every distinct word becomes one dimension, so two texts sharing words end up
 * close and unrelated texts end up far apart. That is enough to exercise the
 * pgvector half of the search — and it makes the assertions repeatable, which
 * a real embedding API would not.
 */
class WordEmbedder extends Embedder {
  get isConfigured(): boolean {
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

    const length = Math.hypot(...vector) || 1;

    return vector.map((value) => value / length);
  }
}

describe('Memories (e2e)', () => {
  let moduleRef: TestingModule;
  let memories: MemoriesService;
  let dataSource: DataSource;
  let user: User;

  const remember = (content: string, importance = 3) =>
    memories.save(user, { content, kind: 'fact', importance });

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [configuration],
          validate: validateEnv,
          envFilePath: ['.env.local', '.env'],
        }),
        DatabaseModule,
        MemoriesModule,
      ],
    })
      .overrideProvider(Embedder)
      .useClass(WordEmbedder)
      .compile();

    memories = moduleRef.get(MemoriesService);
    dataSource = moduleRef.get(DataSource);
  });

  beforeEach(async () => {
    const users = dataSource.getRepository(User);
    user = await users.save(
      users.create({
        googleSub: `test-${randomUUID()}`,
        email: 'rina@example.test',
      }),
    );
  });

  afterEach(async () => {
    await dataSource.getRepository(User).delete(user.id);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  describe('saving', () => {
    it('stores the memory with its embedding', async () => {
      const { memory, merged } = await remember(
        'password wifi kantor: rahasia123',
      );

      expect(merged).toBe(false);

      const [row] = await dataSource.query<{ embedding: string | null }[]>(
        'SELECT embedding FROM memories WHERE id = $1',
        [memory.id],
      );
      expect(row.embedding).not.toBeNull();
    });

    /**
     * F06 §5: an eager model fills memory with near-identical scraps, which
     * then crowd out real answers in every later search.
     */
    it('merges a near-identical memory instead of adding a second one', async () => {
      const first = await remember('aku alergi seafood');
      const second = await remember('aku alergi seafood');

      expect(second.merged).toBe(true);
      expect(second.memory.id).toBe(first.memory.id);
      expect(
        await dataSource.getRepository(Memory).countBy({ userId: user.id }),
      ).toBe(1);
    });

    it('keeps a different memory separate', async () => {
      await remember('aku alergi seafood');
      const other = await remember('nomor rekening BCA 1234567890');

      expect(other.merged).toBe(false);
      expect(
        await dataSource.getRepository(Memory).countBy({ userId: user.id }),
      ).toBe(2);
    });

    /**
     * F06 §2. The plan caps how many memories exist, not how long they live —
     * the inverse of the earlier design, where a free account kept unlimited
     * memories for thirty days and then lost them.
     */
    it('keeps every memory permanently, on every plan', async () => {
      const free = await remember('catatan pengguna gratis');
      expect(free.memory.expiresAt).toBeNull();
    });

    it('stops a free account at its note allowance', async () => {
      for (let index = 0; index < PLAN_LIMITS.free.notes!; index += 1)
        await remember(`catatan nomor ${index} yang berbeda satu sama lain`);

      await expect(remember('satu lagi yang tidak muat')).rejects.toThrow(
        /5 catatan/,
      );
    });

    it('lets a full account keep correcting what it already knows', async () => {
      for (let index = 0; index < PLAN_LIMITS.free.notes!; index += 1)
        await remember(`catatan nomor ${index} yang berbeda satu sama lain`);

      // A merge into an existing memory is not a new one, so the quota must
      // not stand between someone and fixing a fact satsy has wrong.
      const merged = await remember('catatan nomor 0 yang berbeda satu sama lain');
      expect(merged.merged).toBe(true);
    });

    it('does not count document chunks against the note allowance', async () => {
      for (let index = 0; index < PLAN_LIMITS.free.notes!; index += 1)
        await remember(`catatan nomor ${index} yang berbeda satu sama lain`);

      // One 30-page PDF makes dozens of chunks; counting them would let a
      // single upload exhaust the allowance and make the number meaningless.
      const chunk = await memories.save(user, {
        content: 'potongan dokumen dari PDF kontrak vendor',
        kind: 'document_chunk',
        importance: 3,
      });
      expect(chunk.memory.id).toBeTruthy();
    });
  });

  describe('notes page', () => {
    it('lists existing memories of every kind', async () => {
      const fact = await remember('password wifi kantor adalah rahasia123');
      const note = await memories.createNote(user, {
        title: 'Ide kampanye',
        content: 'Coba format video pendek.',
      });

      const [rows, total] = await memories.listNotes(user.id);

      expect(total).toBe(2);
      expect(rows.map((row) => row.id)).toEqual(
        expect.arrayContaining([fact.memory.id, note.id]),
      );
      expect(rows.map((row) => row.kind)).toEqual(
        expect.arrayContaining(['fact', 'note']),
      );
    });

    it('can update and remove an existing non-note memory', async () => {
      const { memory } = await remember('nama kucingku Moka');

      const updated = await memories.updateNote(user.id, memory.id, {
        title: 'Tentang Moka',
        content: 'Nama kucingku Moka dan dia suka tidur.',
      });
      expect(updated).toMatchObject({
        kind: 'fact',
        summary: 'Tentang Moka',
      });

      await memories.removeNote(user.id, memory.id);
      await expect(memories.findNote(user.id, memory.id)).rejects.toThrow();
    });
  });

  describe('hybrid search', () => {
    beforeEach(async () => {
      // These tests are about ranking and truncation, not about the quota, so
      // the fixture user gets a plan that does not cap how many it may hold.
      await dataSource
        .getRepository(User)
        .update(user.id, { plan: 'max', planExpiresAt: new Date(Date.now() + 30 * 86_400_000) });
      user.plan = 'max';
      user.planExpiresAt = new Date(Date.now() + 30 * 86_400_000);

      await remember('password wifi kantor adalah rahasia123');
      await remember(
        'klien A lebih suka dihubungi lewat email daripada telepon',
      );
      await remember('nomor invoice PT Maju Bersama adalah INV-2026-0871');
      await remember('vendor catering kontraknya habis 31 Desember 2026');
    });

    it('finds a memory by the words the user actually used', async () => {
      const hits = await memories.retrieve(user.id, 'password wifi kantor apa');

      expect(hits[0].content).toContain('rahasia123');
    });

    /** Vector search alone misses this; full text is the half that catches it. */
    it('finds a literal key like an invoice number', async () => {
      const hits = await memories.retrieve(user.id, 'INV-2026-0871');

      expect(hits[0].content).toContain('INV-2026-0871');
    });

    it('returns at most five chunks', async () => {
      for (let index = 0; index < 10; index += 1) {
        await remember(`catatan tambahan nomor ${index} tentang kantor`);
      }

      expect(
        (await memories.retrieve(user.id, 'kantor')).length,
      ).toBeLessThanOrEqual(5);
    });

    it('never reaches another account memories', async () => {
      const users = dataSource.getRepository(User);
      const other = await users.save(
        users.create({
          googleSub: `test-${randomUUID()}`,
          email: 'dimas@example.test',
        }),
      );
      await memories.save(other, {
        content: 'password wifi kantor dimas rahasia',
        kind: 'fact',
        importance: 5,
      });

      const hits = await memories.retrieve(user.id, 'password wifi kantor');

      expect(hits.every((hit) => !hit.content.includes('dimas'))).toBe(true);

      await users.delete(other.id);
    });

    it('leaves an expired memory out of the results', async () => {
      const { memory } = await remember(
        'sudah kedaluwarsa dan tidak boleh muncul',
      );
      await dataSource.query(
        `UPDATE memories SET expires_at = now() - interval '1 day' WHERE id = $1`,
        [memory.id],
      );

      const hits = await memories.retrieve(user.id, 'kedaluwarsa');

      expect(hits.map((hit) => hit.id)).not.toContain(memory.id);
    });

    /** Reading a memory is itself a signal that it is still relevant. */
    it('counts a retrieval as an access', async () => {
      await memories.retrieve(user.id, 'password wifi kantor');

      const [row] = await dataSource.query<{ access_count: number }[]>(
        `SELECT access_count FROM memories WHERE content LIKE '%rahasia123%' AND user_id = $1`,
        [user.id],
      );
      expect(row.access_count).toBeGreaterThan(0);
    });

    it('ranks an important memory above an unimportant one that matches as well', async () => {
      const trivial = await memories.save(user, {
        content: 'kata kunci unik zzyzx sekali saja',
        kind: 'fact',
        importance: 1,
      });
      const vital = await memories.save(user, {
        content: 'kata kunci unik zzyzx sangat penting',
        kind: 'fact',
        importance: 5,
      });

      const hits = await memories.retrieve(user.id, 'zzyzx');
      const ranked = hits.map((hit) => hit.id);

      expect(ranked.indexOf(vital.memory.id)).toBeLessThan(
        ranked.indexOf(trivial.memory.id),
      );
    });
  });
});
