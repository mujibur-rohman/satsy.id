import { describe, expect, it } from 'vitest';
import type { Message } from '../../database/entities/index.js';
import { isAttachmentContentRequest } from './attachment-content-request.js';

const photo = (content: string, kind = 'image') => ({
  content,
  mediaRefs: [{ id: 'media-1', kind }],
}) as Pick<Message, 'content' | 'mediaRefs'>;

describe('attachment content requests', () => {
  it.each([
    'tanggal berakhirnya kapan?',
    'kapan tanggal berakhirnya?',
    'ini isinya apa?',
    'tolong baca foto ini',
    'berapa total di struk ini?',
    'ringkas dokumen ini',
    'simpan file ini, lalu jelaskan isinya',
  ])('refuses to inspect a new attachment: %s', (caption) => {
    expect(isAttachmentContentRequest(photo(caption))).toBe(true);
  });

  it.each(['', 'simpan file ini', 'catat pengeluaran dari struk ini'])
    ('keeps ordinary attachment ingestion: %s', (caption) => {
      expect(isAttachmentContentRequest(photo(caption))).toBe(false);
    });

  it('does not apply to a text question about a previously saved file', () => {
    expect(isAttachmentContentRequest(photo('ini isinya apa?', 'audio'))).toBe(false);
  });
});
