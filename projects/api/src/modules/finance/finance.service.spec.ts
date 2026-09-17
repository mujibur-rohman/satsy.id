import { describe, expect, it } from 'vitest';
import { FINANCE_CATEGORIES } from './finance.service.js';

describe('finance domain', () => {
  it('keeps the canonical category vocabulary documented by F15', () => {
    expect(FINANCE_CATEGORIES).toContain('makanan');
    expect(FINANCE_CATEGORIES).toContain('lainnya');
  });
});
