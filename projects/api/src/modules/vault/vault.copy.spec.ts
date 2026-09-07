import { VAULT_COPY, vaultCopy } from './vault.copy.js';

describe('localized vault copy', () => {
  it('keeps Indonesian as the default', () => {
    expect(vaultCopy(undefined)).toBe(VAULT_COPY);
  });

  it('explains automatic storage, undo, and security honestly in English', () => {
    const copy = vaultCopy('en-US');

    expect(copy.autoStored('bank_account')).toContain('bank account number');
    expect(copy.stored).toBe('🔒 Saved in your vault.');
    expect(copy.undoAction).toContain('regular note');
    expect(copy.honesty).toContain('not end-to-end encryption');
    expect(copy.empty).toBe('Your vault is empty.');
  });
});
