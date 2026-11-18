# Gratis 0 energy, pengingat langganan, dan visibilitas kalender

- Jatah dasar paket Gratis menjadi 0. Energy top-up masih dapat dibeli dan digunakan sampai akhir siklus; dashboard dan pengiriman pengingat tidak memakai energy. Tidak ada migrasi skema database.
- Scheduler memeriksa tanggal berakhir setiap 15 menit. H-3 dan hari H dihitung berdasarkan tanggal kalender di zona waktu akun, bukan selisih 24 jam. Termasuk langganan yang dibatalkan dan kedaluwarsa tengah malam.
- Email wajib diantrekan terpisah dari chat. Konektor aktif pilihan akun digunakan; bila pilihan itu tidak lagi tertaut, konektor yang masih tertaut dipilih. Gangguan konektor tidak menghalangi email dan kegagalan antrean email tidak menghalangi chat.
- Antrean Redis `plan-reminders` diproses oleh scheduler dengan retry 5 kali dan backoff. Job selesai dipertahankan 120 hari untuk mencegah pengiriman ulang pada sweep/restart berikutnya. Kunci mencakup pengguna, tanggal berakhir, dan tahap pengingat. Sebelum pengiriman, email dan chat memeriksa ulang akun dan masa langganan; notifikasi kedaluwarsa setelah perpanjangan dilewati.
- UI Google Calendar dikendalikan `projects/app/lib/ui-features.ts` (`googleCalendar: false`). Komponen koneksi, kartu sinkron, promosi paket, dan penyebutan publik disembunyikan. OAuth login Google, endpoint integrasi, token tersimpan, dan worker sinkronisasi tidak dihapus atau dinonaktifkan.

## Validasi

Unit test backend; integrasi PostgreSQL untuk Gratis/top-up dan H-3/hari H; pengujian Redis dengan worker serta enqueue ulang; audit UI ponsel/desktop, terang/gelap, Indonesia/Inggris. Semua provider pesan/email pada pengujian diganti simulasi.

## Rollback

Gunakan prosedur deployment yang sama dengan rilis lain. Rilis sebelumnya tersedia sebagai image bertag commit lengkap:

```sh
bash /opt/satsy/deploy.sh dc522976d04ac37313ec559af4ea2aaeeb179a64
```

Tidak ada skema yang perlu di-revert. Rollback tersebut juga mengembalikan jatah Gratis 20 energy dan UI kalender lama. Antrean chat baru tetap tersimpan tanpa konsumen sampai versi baru dipasang kembali; periksa job yang tertunda sebelum mengaktifkannya lagi. Verifikasi health API/web, proses scheduler, serta HTTPS setelah pergantian image.
