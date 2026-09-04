import { randomUUID } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { configuration } from '../src/config/configuration.js';
import { validateEnv } from '../src/config/env.validation.js';
import { Item, User } from '../src/database/entities/index.js';
import { DatabaseModule } from '../src/database/database.module.js';
import { ItemsModule } from '../src/modules/items/items.module.js';
import { ItemsRepository } from '../src/modules/items/items.repository.js';

/**
 * Tenant isolation is a property of the SQL that reaches PostgreSQL, so these
 * run against a real database. A mocked repository would pass while the
 * generated query leaked every row in the table.
 */
describe('ItemsRepository (scoped)', () => {
  let moduleRef: TestingModule;
  let items: ItemsRepository;
  let dataSource: DataSource;

  let rina: User;
  let dimas: User;
  let rinaItem: Item;
  let dimasItem: Item;

  const newUser = (name: string): Promise<User> =>
    dataSource.getRepository(User).save(
      dataSource.getRepository(User).create({
        googleSub: `test-${randomUUID()}`,
        email: `${name}@example.test`,
        displayName: name,
      }),
    );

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
        ItemsModule,
      ],
    }).compile();

    items = moduleRef.get(ItemsRepository);
    dataSource = moduleRef.get(DataSource);

    rina = await newUser('rina');
    dimas = await newUser('dimas');
  });

  beforeEach(async () => {
    await dataSource.getRepository(Item).delete({ userId: rina.id });
    await dataSource.getRepository(Item).delete({ userId: dimas.id });

    rinaItem = await items.create(rina.id, {
      kind: 'reminder',
      title: 'bayar listrik',
    });
    dimasItem = await items.create(dimas.id, {
      kind: 'task',
      title: 'kirim invoice',
    });
  });

  afterAll(async () => {
    await dataSource.getRepository(User).delete([rina.id, dimas.id]);
    await moduleRef.close();
  });

  it('stamps the owner from the argument, not from the payload', async () => {
    const smuggled = await items.create(rina.id, {
      kind: 'note',
      title: 'nota',
      // Callers cannot write this in TypeScript; the cast proves the runtime
      // does not trust it either.
      userId: dimas.id,
    } as never);

    expect(smuggled.userId).toBe(rina.id);
  });

  it('lists only the caller rows', async () => {
    const found = await items.find(rina.id);

    expect(found).toHaveLength(1);
    expect(found[0].title).toBe('bayar listrik');
  });

  it('reports another account row as missing, not as forbidden', async () => {
    await expect(
      items.findOne(rina.id, { id: dimasItem.id }),
    ).resolves.toBeNull();
    await expect(
      items.findOneOrFail(rina.id, { id: dimasItem.id }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('scopes every branch of an OR clause', async () => {
    const found = await items.find(rina.id, {
      where: [{ title: 'bayar listrik' }, { title: 'kirim invoice' }],
    });

    expect(found.map((item) => item.title)).toEqual(['bayar listrik']);
  });

  it('refuses to update another account row, and leaves it untouched', async () => {
    await expect(
      items.update(rina.id, { id: dimasItem.id }, { title: 'diubah' }),
    ).rejects.toBeInstanceOf(NotFoundException);

    const untouched = await items.findOneOrFail(dimas.id, { id: dimasItem.id });
    expect(untouched.title).toBe('kirim invoice');
  });

  it('refuses to soft delete another account row', async () => {
    await expect(
      items.softDelete(rina.id, { id: dimasItem.id }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(items.exists(dimas.id, { id: dimasItem.id })).resolves.toBe(
      true,
    );
  });

  it('hides a soft-deleted row from reads but keeps it on disk', async () => {
    await items.softDelete(rina.id, { id: rinaItem.id });

    await expect(
      items.findOne(rina.id, { id: rinaItem.id }),
    ).resolves.toBeNull();
    await expect(items.count(rina.id)).resolves.toBe(0);

    const [row] = await dataSource.query<{ deleted_at: Date | null }[]>(
      'SELECT deleted_at FROM items WHERE id = $1',
      [rinaItem.id],
    );
    expect(row.deleted_at).not.toBeNull();
  });

  it('does not let a write reach a soft-deleted row', async () => {
    await items.softDelete(rina.id, { id: rinaItem.id });

    await expect(
      items.update(rina.id, { id: rinaItem.id }, { title: 'zombie' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('restores a soft-deleted row', async () => {
    await items.softDelete(rina.id, { id: rinaItem.id });
    await items.restore(rina.id, { id: rinaItem.id });

    await expect(
      items.findOne(rina.id, { id: rinaItem.id }),
    ).resolves.not.toBeNull();
  });

  it('keeps the query builder escape hatch scoped', async () => {
    const found = await items.scopedQueryBuilder(rina.id, 'item').getMany();

    expect(found.map((item) => item.userId)).toEqual([rina.id]);
  });
});
