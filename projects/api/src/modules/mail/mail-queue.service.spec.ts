import type { Queue } from 'bullmq';
import { MailQueue } from './mail-queue.service.js';

function setup() {
  const claims = new Set<string>();
  const redis = {
    defineCommand: vi.fn(),
    // Stands in for SET NX: only the first claim of a key succeeds.
    runCommand: vi.fn(async (_name: string, [key]: [string]) => {
      if (claims.has(key)) return null;
      claims.add(key);
      return 'OK';
    }),
    del: vi.fn(async (key: string) => Number(claims.delete(key))),
  };
  const queue = {
    add: vi.fn().mockResolvedValue(undefined),
    getBackend: () => ({ client: Promise.resolve(redis) }),
  } as unknown as Queue;

  return { mail: new MailQueue(queue), queue, redis };
}

const message = { to: 'rina@example.test', subject: 'Halo', html: '<p>Halo</p>' };

describe('MailQueue.enqueueOnce', () => {
  it('queues a key the first time and never again', async () => {
    const { mail, queue } = setup();

    await expect(mail.enqueueOnce(message, 'plan-expiring:user-1:1:first')).resolves.toBe(true);
    await expect(mail.enqueueOnce(message, 'plan-expiring:user-1:1:first')).resolves.toBe(false);

    expect(queue.add).toHaveBeenCalledOnce();
    expect(queue.add).toHaveBeenCalledWith(
      'mail.send',
      expect.objectContaining({ idempotencyKey: 'plan-expiring:user-1:1:first' }),
      { jobId: 'mail-plan-expiring_user-1_1_first' },
    );
  });

  it('releases the claim when the job could not be added, so the next sweep retries', async () => {
    const { mail, queue } = setup();
    vi.mocked(queue.add).mockRejectedValueOnce(new Error('redis down'));

    await expect(mail.enqueueOnce(message, 'trial-ending:user-1:1')).rejects.toThrow('redis down');
    await expect(mail.enqueueOnce(message, 'trial-ending:user-1:1')).resolves.toBe(true);
  });
});
