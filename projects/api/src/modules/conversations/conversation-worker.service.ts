import { UsageService, USAGE_COPY } from '../usage/usage.service.js';
import { HttpException, Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AgentTurn } from '../../database/entities/index.js';
import { inTransaction } from '../../database/transaction-context.js';
import { AgentService, type AgentReply } from '../agent/agent.service.js';
import { ChannelLinkingService } from '../channels/channel-linking.service.js';
import { ChannelRegistry } from '../gateway/channel-registry.js';
import { GATEWAY_COPY } from '../gateway/gateway.copy.js';
import { ItemsService } from '../items/items.service.js';
import { MessagesRepository } from '../messages/messages.repository.js';
import { UserPreferencesRepository } from '../users/user-preferences.repository.js';
import { UsersRepository } from '../users/users.repository.js';
import { ConversationsRepository } from './conversations.repository.js';
import type { ConversationJob } from './conversation-queue.service.js';

const MAX_AGENT_FAILURES = 3;

@Injectable()
export class ConversationWorker {
  private readonly logger = new Logger(ConversationWorker.name);
  constructor(
    private readonly source: DataSource,
    private readonly usage: UsageService,
    private readonly turns: ConversationsRepository,
    private readonly messages: MessagesRepository,
    private readonly agent: AgentService,
    private readonly users: UsersRepository,
    private readonly preferences: UserPreferencesRepository,
    private readonly linking: ChannelLinkingService,
    private readonly channels: ChannelRegistry,
    private readonly items: ItemsService,
  ) {}

  async run(data: ConversationJob): Promise<'done' | 'waiting'> {
    // A session advisory lock covers both preparation and delivery, even across
    // multiple worker processes. Different users can progress concurrently.
    const runner = this.source.createQueryRunner();
    await runner.connect();
    let locked = false;
    const key = `conversation:${data.userId}`;
    try {
      const [result] = await runner.query(
        'SELECT pg_try_advisory_lock(hashtextextended($1, 0)) AS locked',
        [key],
      );
      locked = result.locked;
      if (!locked) return 'waiting';

      let turn = await this.turns.findOne(data.userId, { id: data.turnId });
      if (!turn || turn.completedAt) return 'done';
      if ((await this.turns.firstPending(data.userId))?.id !== turn.id)
        return 'waiting';

      const user = await this.users.findById(turn.userId);
      const link = await this.linking.identify(
        turn.channel,
        turn.channelUserId,
      );
      if (!user || !link?.isActive || link.userId !== turn.userId) {
        await this.turns.update(
          turn.userId,
          { id: turn.id },
          { completedAt: new Date() },
        );
        return 'done';
      }

      if (!turn.reply) {
        try {
          await inTransaction(this.source, async () => {
            const current = await this.turns.findOneOrFail(
              turn!.userId,
              { id: turn!.id },
              {
                lock: { mode: 'pessimistic_write' },
              },
            );
            if (current.reply || current.completedAt) return;
            const message = await this.messages.findOneOrFail(current.userId, {
              id: current.inboundMessageId,
            });
            const action = /^(done|snooze1h|snooze1d):([0-9a-f-]{36})$/.exec(
              message.content?.trim() ?? '',
            );
            const quota = !action && message.content
              ? await this.usage.consumeTurn(user) : null;
            const reply = action
              ? plainReply(await this.runAction(current, action[1], action[2]))
              : !message.content
                ? plainReply(GATEWAY_COPY.textOnly)
                : quota && !quota.allowed
                  ? plainReply(USAGE_COPY.trialLimit)
                  : await this.agent.respond({
                    cheapModel: quota?.cheap,
                    user,
                    preference: await this.preferences.find(current.userId),
                    text: message.content,
                    history: await this.turns.history(current),
                    // Relative dates stay anchored to acceptance, even on retry.
                    now: current.createdAt,
                  });
            if (quota?.notify) reply.text += `\n\n${USAGE_COPY.fairUse}`;
            await this.turns.update(
              current.userId,
              { id: current.id },
              { reply },
            );
          });
        } catch (error) {
          this.logger.error(`Agent turn ${turn.id} failed`, error);
          const failures = turn.failures + 1;
          await this.turns.update(
            turn.userId,
            { id: turn.id },
            {
              failures,
              ...(failures >= MAX_AGENT_FAILURES && {
                reply: plainReply(GATEWAY_COPY.agentUnavailable),
              }),
            },
          );
          if (failures < MAX_AGENT_FAILURES) throw error;
        }
        turn = await this.turns.findOneOrFail(data.userId, { id: data.turnId });
      }
      if (turn.completedAt || !turn.reply) return 'done';

      // Re-check after a potentially slow model call. Never send queued private
      // content to a chat that was unlinked/reassigned while it was running.
      const destination = await this.linking.identify(
        turn.channel,
        turn.channelUserId,
      );
      if (
        !destination?.isActive ||
        destination.userId !== turn.userId ||
        !(await this.users.findById(turn.userId))
      ) {
        await this.turns.update(
          turn.userId,
          { id: turn.id },
          { completedAt: new Date() },
        );
        return 'done';
      }
      const adapter = this.channels.get(turn.channel);
      if (!adapter)
        throw new Error(`No adapter registered for ${turn.channel}`);
      const sent = await adapter.send(turn.channelUserId, {
        text: turn.reply.text,
        idempotencyKey: `turn:${turn.id}`,
      });
      const ready = turn;
      await inTransaction(this.source, async () => {
        const current = await this.turns.findOneOrFail(
          ready.userId,
          { id: ready.id },
          {
            lock: { mode: 'pessimistic_write' },
          },
        );
        if (current.completedAt) return;
        const reply = ready.reply!;
        await this.messages.create(ready.userId, {
          channel: ready.channel,
          channelMessageId: sent.channelMessageId || null,
          direction: 'outbound',
          role: 'assistant',
          content: reply.text,
          model: reply.model || null,
          tokensIn: reply.usage.inputTokens,
          tokensOut: reply.usage.outputTokens,
          cacheReadTokens: reply.usage.cachedTokens,
        });
        await this.turns.update(
          ready.userId,
          { id: ready.id },
          { completedAt: new Date() },
        );
      });
      return 'done';
    } finally {
      try {
        if (locked)
          await runner.query(
            'SELECT pg_advisory_unlock(hashtextextended($1, 0))',
            [key],
          );
      } finally {
        await runner.release();
      }
    }
  }

  private async runAction(
    turn: AgentTurn,
    verb: string,
    itemId: string,
  ): Promise<string> {
    try {
      if (verb === 'done') {
        await this.items.complete(turn.userId, itemId);
        return GATEWAY_COPY.itemDone;
      }
      const hours = verb === 'snooze1h' ? 1 : 24;
      await this.items.snooze(turn.userId, itemId, {
        until: new Date(
          turn.createdAt.getTime() + hours * 3_600_000,
        ).toISOString(),
      });
      return GATEWAY_COPY.itemSnoozed(
        hours === 1 ? 'satu jam lagi' : 'besok jam segini',
      );
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === 404)
        return GATEWAY_COPY.itemGone;
      throw error;
    }
  }
}

function plainReply(text: string): AgentReply {
  return {
    text,
    model: '',
    toolCalls: 0,
    usage: {
      inputTokens: 0,
      outputTokens: 0,
      cachedTokens: 0,
      reasoningTokens: 0,
    },
  };
}
