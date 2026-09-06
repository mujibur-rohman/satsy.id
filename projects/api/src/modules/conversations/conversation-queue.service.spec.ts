import type { Queue } from 'bullmq';
import type { AgentTurn } from '../../database/entities/index.js';
import { ConversationQueue } from './conversation-queue.service.js';

describe('Conversation queue handoff', () => {
  it('bounds latency and pending operations during a Redis outage, then recovers', async () => {
    vi.useFakeTimers();
    let restore!: (value: undefined) => void;
    const connection = new Promise<undefined>((resolve) => {
      restore = resolve;
    });
    const queue = {
      getJob: vi.fn(() => connection),
      add: vi.fn().mockResolvedValue(undefined),
    };
    const service = new ConversationQueue(queue as unknown as Queue);
    const turn = (id: number) =>
      ({ id: String(id), userId: 'user', completedAt: null }) as AgentTurn;
    try {
      const handoffs = Array.from({ length: 100 }, (_, id) =>
        service.enqueue(turn(id)),
      );
      handoffs.push(service.enqueue(turn(0)));
      await vi.advanceTimersByTimeAsync(2000);
      await Promise.all(handoffs);
      expect(queue.getJob).toHaveBeenCalledTimes(32);
      expect(queue.add).not.toHaveBeenCalled();
      restore(undefined);
      await vi.advanceTimersByTimeAsync(0);
      expect(queue.add).toHaveBeenCalledTimes(32);
      await service.enqueue(turn(99));
      expect(queue.add).toHaveBeenCalledTimes(33);
    } finally {
      restore(undefined);
      vi.useRealTimers();
    }
  });

  it('retries failed queue jobs while leaving active jobs alone', async () => {
    const retry = vi.fn().mockResolvedValue(undefined);
    const queue = {
      getJob: vi.fn().mockResolvedValue({ isFailed: async () => true, retry }),
      add: vi.fn(),
    };
    const service = new ConversationQueue(queue as unknown as Queue);
    const turn = { id: '1', userId: 'user', completedAt: null } as AgentTurn;
    await service.enqueue(turn);
    expect(retry).toHaveBeenCalledWith('failed', {
      resetAttemptsMade: true,
      resetAttemptsStarted: true,
    });
    queue.getJob.mockResolvedValue({ isFailed: async () => false, retry });
    await service.enqueue(turn);
    expect(retry).toHaveBeenCalledTimes(1);
    expect(queue.add).not.toHaveBeenCalled();
  });
});
