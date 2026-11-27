import { whileTyping } from './typing-keepalive.js';

describe('whileTyping', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows typing at once, repeats it while the work runs, and stops after', async () => {
    vi.useFakeTimers();
    const show = vi.fn().mockResolvedValue(undefined);
    let finish!: (value: string) => void;
    const result = whileTyping(
      show,
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
      4000,
    );

    expect(show).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(8000);
    expect(show).toHaveBeenCalledTimes(3);

    finish('reply');
    await expect(result).resolves.toBe('reply');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(show).toHaveBeenCalledTimes(3);
  });

  it('stops the indicator when the work fails, and keeps the error', async () => {
    vi.useFakeTimers();
    const show = vi.fn().mockResolvedValue(undefined);

    await expect(
      whileTyping(show, () => Promise.reject(new Error('model down')), 4000),
    ).rejects.toThrow('model down');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('never lets a refused indicator break the reply', async () => {
    const show = vi.fn().mockRejectedValue(new Error('channel refused'));
    const thrown = vi.fn(() => {
      throw new Error('sync failure');
    });

    await expect(whileTyping(show, async () => 'reply', 4000)).resolves.toBe(
      'reply',
    );
    await expect(whileTyping(thrown, async () => 'reply', 4000)).resolves.toBe(
      'reply',
    );
  });
});
