import { describe, expect, it } from 'vitest';
import { filterJobPayload } from '../constants/queue-payload-whitelist.constant.js';
import { PROTECTED_QUEUES } from '../services/admin-queues.service.js';

describe('group job metadata', () => {
  it('keeps identifiers while dropping message content', () => {
    expect(
      filterJobPayload('groups', {
        itemId: 'item-1',
        userId: 'user-1',
        channel: 'telegram',
        text: 'private message',
        caption: 'private caption',
      }),
    ).toEqual({ itemId: 'item-1', userId: 'user-1', channel: 'telegram' });
  });

  it('requires confirmation before pausing group reminders', () => {
    expect(PROTECTED_QUEUES.has('groups')).toBe(true);
  });
});
