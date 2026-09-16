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
        started: `Your plan is now Free, which keeps up to 50 MB of files, and yours are over that. On ${date} your oldest files will be permanently deleted until the rest fits. Delete some first, or upgrade before then to keep them all.`,
        final: `Tomorrow your oldest files will be permanently deleted until the rest fits in 50 MB. Delete some, or upgrade before ${date} to keep them all.`,
      }
    : {
        started: `Paketmu sekarang Gratis, yang menyimpan file sampai 50 MB, dan file-mu lebih dari itu. Pada ${date}, file paling lama dihapus permanen sampai sisanya muat. Hapus sebagian dulu, atau upgrade sebelum tanggal itu untuk menyimpan semuanya.`,
        final: `Besok file paling lamamu dihapus permanen sampai sisanya muat di 50 MB. Hapus sebagian, atau upgrade sebelum ${date} untuk menyimpan semuanya.`,
      };
}
