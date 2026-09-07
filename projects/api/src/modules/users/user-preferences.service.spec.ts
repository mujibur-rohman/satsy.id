import { moveWallTime } from './user-preferences.service.js';

describe('moveWallTime', () => {
  it('keeps the local clock when moving between Indonesian zones', () => {
    const jakartaNine = new Date('2030-01-10T02:15:30.123Z');

    expect(
      moveWallTime(jakartaNine, 'Asia/Jakarta', 'Asia/Makassar')?.toISOString(),
    ).toBe('2030-01-10T01:15:30.123Z');
  });

  it('uses the destination offset at the scheduled date', () => {
    const londonNineInSummer = new Date('2030-07-10T08:00:00.000Z');

    expect(
      moveWallTime(
        londonNineInSummer,
        'Europe/London',
        'Australia/Sydney',
      )?.toISOString(),
    ).toBe('2030-07-09T23:00:00.000Z');
  });

  it('leaves null timestamps alone', () => {
    expect(moveWallTime(null, 'Asia/Jakarta', 'Asia/Makassar')).toBeNull();
  });
});
