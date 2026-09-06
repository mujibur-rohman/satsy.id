import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import { AGENT_QUEUE } from '../queue/queue.module.js';
import type { AgentTurn } from '../../database/entities/index.js';

export const CONVERSATION_JOB = 'agent.turn';
export const conversationJobId = (id: string) => `turn-${id}`;
export interface ConversationJob {
  userId: string;
  turnId: string;
}
const HANDOFF_TIMEOUT_MS = 2000;
const MAX_PENDING_HANDOFFS = 32;

@Injectable()
export class ConversationQueue {
  private readonly logger = new Logger(ConversationQueue.name);
  private readonly handoffs = new Map<string, Promise<void>>();
  constructor(@InjectQueue(AGENT_QUEUE) private readonly queue: Queue) {}

  async enqueue(turn: AgentTurn): Promise<void> {
    if (turn.completedAt) return;
    let operation = this.handoffs.get(turn.id);
    if (!operation) {
      // Redis may be reconnecting indefinitely. Bound both gateway latency
      // and outstanding handoffs; the database retains everything else.
      if (this.handoffs.size >= MAX_PENDING_HANDOFFS) return;
      operation = this.dispatch(turn)
        .catch((error: unknown) => {
          this.logger.warn(
            `Turn ${turn.id} awaits queue recovery: ${String(error)}`,
          );
        })
        .finally(() => {
          this.handoffs.delete(turn.id);
        });
      this.handoffs.set(turn.id, operation);
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        operation,
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, HANDOFF_TIMEOUT_MS);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async dispatch(turn: AgentTurn): Promise<void> {
    const id = conversationJobId(turn.id);
    const existing = await this.queue.getJob(id);
    if (existing) {
      if (await existing.isFailed()) {
        await existing.retry('failed', {
          resetAttemptsMade: true,
          resetAttemptsStarted: true,
        });
      }
      return;
    }
    await this.queue.add(
      CONVERSATION_JOB,
      {
        userId: turn.userId,
        turnId: turn.id,
      } satisfies ConversationJob,
      { jobId: id },
    );
  }
}
