import type { User } from '../../database/entities/index.js';

export function storageRetentionCopy(
  user: Pick<User, 'locale' | 'timezone'>,
  purgeAt: Date,
): { started: string; final: string } {
  const date = new Intl.DateTimeFormat(
    user.locale === 'en-US' ? 'en-US' : 'id-ID',
    {
      timeZone: user.timezone,
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    },
  ).format(purgeAt);

  return user.locale === 'en-US'
    ? {
        started: `Your plan is now Free. Existing files remain available until ${date}, then they will be permanently deleted. Upgrade before that date to keep them.`,
        final: `Your stored files will be permanently deleted tomorrow. Upgrade before ${date} to keep them.`,
      }
    : {
        started: `Paketmu sekarang Gratis. File lama tetap tersedia sampai ${date}, lalu akan dihapus permanen. Upgrade sebelum tanggal tersebut untuk mempertahankannya.`,
        final: `File tersimpanmu akan dihapus permanen besok. Upgrade sebelum ${date} untuk mempertahankannya.`,
      };
}
