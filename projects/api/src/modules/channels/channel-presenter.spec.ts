import type { ChannelLink } from '../../database/entities/index.js';
import { displayIdentity, toChannelLinkDto } from './channel-presenter.js';

const link = (patch: Partial<ChannelLink>): ChannelLink =>
  ({
    id: 'link-1',
    userId: 'user-1',
    channel: 'telegram',
    channelUserId: '12345',
    channelUsername: null,
    verifiedAt: new Date('2026-09-10T00:00:00.000Z'),
    isActive: true,
    createdAt: new Date('2026-09-10T00:00:00.000Z'),
    ...patch,
  }) as ChannelLink;

describe('channel presenter', () => {
  it('shows a Telegram username instead of its numeric chat id', () => {
    expect(displayIdentity(link({ channelUsername: 'rina_satsy' }))).toBe(
      '@rina_satsy',
    );
  });

  it('shows a WhatsApp JID as an E.164 phone number', () => {
    expect(
      displayIdentity(
        link({
          channel: 'whatsapp',
          channelUserId: '628123456789@c.us',
        }),
      ),
    ).toBe('+628123456789');
  });

  it('does not expose an internal id when no display identity is available', () => {
    expect(displayIdentity(link({}))).toBeNull();
    expect(
      displayIdentity(
        link({ channel: 'whatsapp', channelUserId: 'opaque-user@lid' }),
      ),
    ).toBeNull();
  });

  it('uses the display identity in the API response', () => {
    expect(
      toChannelLinkDto(link({ channelUsername: 'rina_satsy' })),
    ).toMatchObject({ displayIdentity: '@rina_satsy' });
  });
});
