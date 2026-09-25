import { MAX_LINKS, findLinks, isPrivateAddress, onlyLink } from './links.js';

describe('Finding links in a message', () => {
  it('recognizes a URL sent without an explanation', () => {
    expect(onlyLink(' https://satsy.id/harga ')).toBe('https://satsy.id/harga');
    expect(onlyLink('harga: https://satsy.id/harga')).toBeUndefined();
  });
  it('finds one in the middle of a sentence, without its full stop', () => {
    expect(
      findLinks('nanti baca ini https://satsy.id/harga. penting katanya'),
    ).toEqual(['https://satsy.id/harga']);
  });

  it('has nothing to find in ordinary text', () => {
    expect(findLinks('besok meeting jam 10')).toEqual([]);
    expect(findLinks(null)).toEqual([]);
  });

  it('ignores schemes that are not the web', () => {
    expect(findLinks('file:///etc/passwd dan ftp://host/x')).toEqual([]);
  });

  it('stops at two, however many are pasted', () => {
    const text = Array.from(
      { length: 8 },
      (_, index) => `https://example.test/${index}`,
    ).join(' ');

    expect(findLinks(text)).toHaveLength(MAX_LINKS);
  });

  it('counts the same link once', () => {
    expect(findLinks('https://satsy.id/a https://satsy.id/a')).toEqual([
      'https://satsy.id/a',
    ]);
  });
});

describe('Refusing satsy its own network', () => {
  it('refuses loopback, private ranges and the metadata service', () => {
    for (const address of [
      '127.0.0.1',
      '10.1.2.3',
      '192.168.1.1',
      '172.16.0.1',
      '172.31.255.255',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '224.0.0.1',
      '::1',
      '::',
      'fd00::1',
      'fe80::1',
      '::ffff:127.0.0.1',
    ]) {
      expect(isPrivateAddress(address)).toBe(true);
    }
  });

  it('allows the public internet', () => {
    for (const address of [
      '8.8.8.8',
      '1.1.1.1',
      '172.32.0.1',
      '192.169.0.1',
      '2606:4700::1111',
    ]) {
      expect(isPrivateAddress(address)).toBe(false);
    }
  });

  it('refuses anything that is not an address at all', () => {
    expect(isPrivateAddress('localhost')).toBe(true);
    expect(isPrivateAddress('')).toBe(true);
  });
});
