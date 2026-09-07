import { randomUUID } from 'node:crypto';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { configuration } from '../src/config/configuration.js';
import { validateEnv } from '../src/config/env.validation.js';
import {
  AuditLog,
  EMBEDDING_DIMENSIONS,
  Memory,
  User,
} from '../src/database/entities/index.js';
import { DatabaseModule } from '../src/database/database.module.js';
import { Embedder } from '../src/modules/memories/embedder.js';
import { MemoriesService } from '../src/modules/memories/memories.service.js';
import { VaultModule } from '../src/modules/vault/vault.module.js';
import { VaultService } from '../src/modules/vault/vault.service.js';

/** Same deterministic stand-in the memories suite uses. */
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

const ACCOUNT_NUMBER = '1234567890';
const SECRET = `Rekening BCA ${ACCOUNT_NUMBER} atas nama Rina Puspita`;

/**
 * F07 against a real Postgres. The unit tests prove the service writes the
 * right shape; this proves the database ends up holding it, that the search
 * everything else uses cannot see it, and that every opening leaves a row
 * behind.
 */
describe('Vault (e2e)', () => {
  let moduleRef: TestingModule;
  let vault: VaultService;
  let memories: MemoriesService;
  let dataSource: DataSource;
  let user: User;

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
        VaultModule,
      ],
    })
      .overrideProvider(Embedder)
      .useClass(WordEmbedder)
      .compile();

    vault = moduleRef.get(VaultService);
    memories = moduleRef.get(MemoriesService);
    dataSource = moduleRef.get(DataSource);
  });

  beforeEach(async () => {
    const users = dataSource.getRepository(User);
    user = await users.save(
      users.create({
        googleSub: `test-${randomUUID()}`,
        email: 'rina@example.test',
        plan: 'pro',
      }),
    );
  });

  afterEach(async () => {
    await dataSource.getRepository(AuditLog).delete({ userId: user.id });
    await dataSource.getRepository(User).delete(user.id);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  const rowOf = (id: string) =>
    dataSource.getRepository(Memory).findOneByOrFail({ id });

  it('is configured — a run without VAULT_ENCRYPTION_KEY proves nothing', () => {
    expect(vault.isConfigured).toBe(true);
  });

  describe('what the database ends up holding', () => {
    it('has the secret nowhere in the clear', async () => {
      const created = await vault.create(user, {
        title: 'Rekening BCA',
        content: SECRET,
      });
      const row = await rowOf(created.id);

      expect(row.content).toBe('');
      expect(row.embedding).toBeNull();
      expect(row.isVault).toBe(true);
      expect(row.contentEncrypted).not.toBeNull();
      expect(row.contentEncrypted!.toString('utf8')).not.toContain(
        ACCOUNT_NUMBER,
      );
    });

    /**
     * The constraint is the guarantee the rest of the feature leans on, so it
     * is asserted against the running database rather than trusted because the
     * migration says so.
     */
    it('refuses a vault row that still carries plaintext', async () => {
      await expect(
        dataSource.query(
          `INSERT INTO memories (user_id, content, content_encrypted, is_vault, kind)
           VALUES ($1, $2, '\\x01'::bytea, true, 'note')`,
          [user.id, SECRET],
        ),
      ).rejects.toThrow(/memories_vault_shape/);
    });

    it('refuses a vault row with no ciphertext', async () => {
      await expect(
        dataSource.query(
          `INSERT INTO memories (user_id, content, is_vault, kind)
           VALUES ($1, '', true, 'note')`,
          [user.id],
        ),
      ).rejects.toThrow(/memories_vault_shape/);
    });
  });

  /**
   * F07 §9: "isi brankas bocor ke konteks rutin — 0". This is that number,
   * measured against the real hybrid query rather than against a filter in a
   * service that a later refactor could route around.
   */
  describe('isolation from routine retrieval', () => {
    beforeEach(async () => {
      await vault.create(user, { title: 'Rekening BCA', content: SECRET });
      await memories.save(user, {
        content: 'Rina lebih suka meeting pagi',
        kind: 'fact',
        importance: 3,
      });
    });

    it('does not return vault content to a search that would match it', async () => {
      const hits = await memories.search(user.id, 'rekening BCA Rina');

      expect(hits.map((hit) => hit.content)).not.toContain(SECRET);
      expect(
        hits.some((hit) => hit.content.includes(ACCOUNT_NUMBER)),
      ).toBe(false);
    });

    it('still answers ordinary questions from ordinary memory', async () => {
      const hits = await memories.search(user.id, 'meeting pagi');

      expect(hits).not.toHaveLength(0);
    });

    it('keeps vault entries off the notes page', async () => {
      const [notes] = await memories.listNotes(user.id);

      expect(notes.map((note) => note.content)).not.toContain(SECRET);
    });

    it('lists them in the vault, by label only', async () => {
      const [entries] = await vault.list(user.id);

      expect(entries).toHaveLength(1);
      expect(entries[0].summary).toBe('Rekening BCA');
      expect(entries[0].content).toBe('');
    });

    it('finds them by label, since the content is not there to search', async () => {
      const [byLabel] = await vault.list(user.id, 'bca');
      const [byContent] = await vault.list(user.id, ACCOUNT_NUMBER);

      expect(byLabel).toHaveLength(1);
      expect(byContent).toHaveLength(0);
    });
  });

  describe('direct access', () => {
    it('returns the content and writes an audit row', async () => {
      const created = await vault.create(user, {
        title: 'Rekening BCA',
        content: SECRET,
      });

      const opened = await vault.open(user, created.id, 'chat');

      expect(opened.content).toBe(SECRET);

      const log = await dataSource.getRepository(AuditLog).find({
        where: { userId: user.id, action: 'vault_read' },
      });

      expect(log).toHaveLength(1);
      expect(log[0].target).toBe(created.id);
    });

    it('will not open another account\'s entry', async () => {
      const users = dataSource.getRepository(User);
      const other = await users.save(
        users.create({
          googleSub: `test-${randomUUID()}`,
          email: 'dimas@example.test',
        }),
      );
      const created = await vault.create(user, {
        title: 'Rekening BCA',
        content: SECRET,
      });

      await expect(vault.open(other, created.id)).rejects.toThrow(
        /tidak ditemukan/,
      );

      await users.delete(other.id);
    });
  });

  describe('the undo', () => {
    it('puts a marked memory back into ordinary search', async () => {
      const { memory } = await memories.save(user, {
        content: SECRET,
        kind: 'fact',
        importance: 3,
      });

      await vault.mark(user, memory.id);
      expect((await rowOf(memory.id)).content).toBe('');
      expect(await memories.search(user.id, 'rekening BCA')).toHaveLength(0);

      await vault.unmark(user, memory.id);

      const row = await rowOf(memory.id);
      expect(row.content).toBe(SECRET);
      expect(row.contentEncrypted).toBeNull();
      expect(row.embedding).not.toBeNull();
      expect(await memories.search(user.id, 'rekening BCA')).not.toHaveLength(
        0,
      );
    });
  });
});
