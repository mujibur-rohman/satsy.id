import { describe, expect, it } from 'vitest';
import { fileSearchWords } from './attachments.repository.js';

describe('file search words', () => {
  it('ignores colloquial request words while keeping description keywords', () => {
    expect(fileSearchWords('yg poster edukatif')).toEqual(['poster', 'edukatif']);
    expect(fileSearchWords('kirimin foto yg poster edukatif dong')).toEqual([
      'poster', 'edukatif',
    ]);
  });
});
