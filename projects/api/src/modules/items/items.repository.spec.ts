import type { Repository } from 'typeorm';
import type { Item } from '../../database/entities/index.js';
import { ItemsRepository } from './items.repository.js';

describe('ItemsRepository.scheduleConflicts', () => {
  it('uses half-open overlap bounds and excludes the edited event', async () => {
    const find = vi.fn().mockResolvedValue([]);
    const repository = new ItemsRepository({
      find,
    } as unknown as Repository<Item>);
    const startsAt = new Date('2026-09-10T07:00:00.000Z');
    const endsAt = new Date('2026-09-10T08:00:00.000Z');

    await repository.scheduleConflicts('user-1', startsAt, endsAt, 'event-1');

    const options = find.mock.calls[0][0] as {
      where: Array<Record<string, unknown>>;
      take: number;
    };
    const where = options.where[0];
    const dueAt = where.dueAt as { _type: string; _value: Date };
    const eventEnd = where.endsAt as { _type: string; _value: Date };
    const id = where.id as { _type: string; _value: string };

    expect(where.userId).toBe('user-1');
    expect(dueAt).toMatchObject({ _type: 'lessThan', _value: endsAt });
    expect(eventEnd).toMatchObject({ _type: 'moreThan', _value: startsAt });
    expect(id).toMatchObject({ _type: 'not', _value: 'event-1' });
    expect(options.take).toBe(20);
  });
});
