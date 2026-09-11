import type { ConfigService } from '@nestjs/config';
import type { User } from '../../database/entities/index.js';
import type { UsersRepository } from '../users/users.repository.js';
import { AuthService } from './auth.service.js';
import type { GoogleOAuthService } from './google-oauth.service.js';
import type { SessionService } from './session.service.js';

const sessionConfig = {
  secret: 'test-secret-that-is-long-enough',
  ttlDays: 30,
  webAppUrl: 'http://localhost:3000',
};

const profile = {
  googleSub: 'google-user-1',
  email: 'rina@example.test',
  displayName: 'Rina',
};

function setup(existing: User | null = null) {
  const google = {
    consentUrl: vi.fn().mockReturnValue('https://accounts.google.test/consent'),
    profileFromCode: vi.fn().mockResolvedValue(profile),
  } as unknown as GoogleOAuthService;
  const sessions = {
    issueState: vi.fn().mockReturnValue('signed-state'),
    readState: vi.fn().mockReturnValue({
      timezone: 'Asia/Jakarta',
      locale: 'en-US',
    }),
  } as unknown as SessionService;
  const users = {
    findByGoogleSub: vi.fn().mockResolvedValue(existing),
    create: vi.fn().mockImplementation((input, timezone, locale) =>
      Promise.resolve({
        ...input,
        id: 'user-1',
        timezone,
        locale,
        onboardedAt: null,
      }),
    ),
    refreshProfile: vi.fn().mockResolvedValue(undefined),
  } as unknown as UsersRepository;
  const config = {
    getOrThrow: vi.fn().mockReturnValue(sessionConfig),
  } as unknown as ConfigService;

  return {
    service: new AuthService(google, sessions, users, config),
    google,
    sessions,
    users,
  };
}

describe('AuthService locale handoff', () => {
  it('signs the browser locale into the OAuth state', () => {
    const { service, google, sessions } = setup();

    expect(service.startSignIn('Asia/Makassar', 'en-US')).toBe(
      'https://accounts.google.test/consent',
    );
    expect(sessions.issueState).toHaveBeenCalledWith('Asia/Makassar', 'en-US');
    expect(google.consentUrl).toHaveBeenCalledWith('signed-state');
  });

  it('uses the signed locale when creating a new account', async () => {
    const { service, users } = setup();

    const user = await service.completeSignIn('google-code', 'signed-state');

    expect(users.create).toHaveBeenCalledWith(profile, 'Asia/Jakarta', 'en-US');
    expect(user.locale).toBe('en-US');
  });

  it('does not overwrite the locale of a returning account', async () => {
    const existing = {
      id: 'user-1',
      ...profile,
      displayName: 'Nama Pilihan',
      timezone: 'Asia/Jakarta',
      locale: 'id-ID',
      deletedAt: null,
    } as User;
    const { service, users } = setup(existing);

    const user = await service.completeSignIn('google-code', 'signed-state');

    expect(users.create).not.toHaveBeenCalled();
    expect(users.refreshProfile).toHaveBeenCalledWith(existing.id, profile);
    expect(user.displayName).toBe('Nama Pilihan');
    expect(user.locale).toBe('id-ID');
  });
});
