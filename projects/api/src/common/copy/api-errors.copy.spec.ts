import {
  API_ERRORS,
  API_ERRORS_EN,
  apiErrors,
  translateApiMessage,
} from './api-errors.copy.js';

describe('localized API errors', () => {
  it('keeps Indonesian as the default and selects English explicitly', () => {
    expect(apiErrors(undefined)).toBe(API_ERRORS);
    expect(apiErrors('en-US')).toBe(API_ERRORS_EN);
  });

  it('translates static and parameterized errors', () => {
    expect(translateApiMessage(API_ERRORS.invalidTimezone, 'en-US')).toBe(
      API_ERRORS_EN.invalidTimezone,
    );
    expect(translateApiMessage(API_ERRORS.folderTooDeep(3), 'en-US')).toBe(
      API_ERRORS_EN.folderTooDeep(3),
    );
    expect(
      translateApiMessage(API_ERRORS.uploadTooLarge('25 MB'), 'en-US'),
    ).toBe(API_ERRORS_EN.uploadTooLarge('25 MB'));
    expect(translateApiMessage(API_ERRORS.notFound('Berkas'), 'en-US')).toBe(
      'File was not found.',
    );
    expect(
      translateApiMessage(
        API_ERRORS.channelTakenByAnotherAccount('telegram'),
        'en-US',
      ),
    ).toBe(API_ERRORS_EN.channelTakenByAnotherAccount('telegram'));
    expect(translateApiMessage('Pembayaran tidak ditemukan.', 'en-US')).toBe(
      'Payment was not found.',
    );
  });

  it('leaves unknown messages and Indonesian requests untouched', () => {
    expect(translateApiMessage('Pesan khusus', 'en-US')).toBe('Pesan khusus');
    expect(translateApiMessage(API_ERRORS.invalidTimezone, 'id-ID')).toBe(
      API_ERRORS.invalidTimezone,
    );
  });
});
