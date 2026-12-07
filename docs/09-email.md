# Email Transaksional

Terakhir diperbarui: 2026-09-14

Email dikirim lewat antrean BullMQ, lalu proses `scheduler` meneruskannya ke
Resend. Templatenya ada di
[`satsy-emails.ts`](../projects/api/src/modules/mail/templates/satsy-emails.ts).

## Daftar email

| Fitur | Email | Trigger | Dikirim dari |
|-------|-------|---------|--------------|
| Onboarding (F01) | Selamat datang | Akun baru dibuat | `AuthService` |
| Langganan (F11) | Bukti pembayaran | Pembayaran Tripay lunas (`PAID`), baik langganan baru, perpanjangan, maupun upgrade Pro → Max | `BillingService.apply` |
| Langganan (F11) | Tagihan menunggu dibayar | Kode Virtual Account atau gerai retail dibuat. QRIS dan e-wallet tidak, karena dibayar saat itu juga | `BillingService.checkout` |
| Langganan (F11) | Langganan hampir habis | H-3 dan hari terakhir sebelum `plan_expires_at`. User yang sudah cancel dilewati | `PlanReminderService` (sweep per jam) |
| Trial | Trial hampir habis | H-3 sebelum trial berakhir | `PlanReminderService` |
| Langganan (F11) | Konfirmasi pembatalan | `POST /billing/cancel`, hanya saat pertama kali dibatalkan | `BillingService.cancel` |
| Langganan (F11) | Paket berakhir, turun ke Gratis | Akun turun ke Gratis (H+4, atau H+0 kalau cancel). Berlaku juga untuk trial | `StorageRetentionService` |
| File (F07) | File akan dihapus besok | H-1 sebelum `storage_purge_at`. Tetap dikirim walau pesan chat gagal terkirim | `StorageRetentionService` |
| Kanal WhatsApp (F12) | WhatsApp Satsy terputus | Sesi WAHA yang pernah tersambung berstatus `SCAN_QR_CODE` atau `FAILED` selama 15 menit. Penerimanya user dengan kanal utama WhatsApp | `WhatsAppOutageService` (cek per 5 menit) |
| Kalender (F05) | Google Calendar terputus | Koneksi berubah dari `active` ke `needs_reauth` | `CalendarService` |
| Data & Privasi (F10) | Salinan data diunduh | `GET /users/data-export` | `DataPrivacyService` |
| Data & Privasi (F10) | Akun dihapus | Penghapusan akun selesai | `DataPrivacyService` |

## Cara kerja

**Tidak dobel.** Email yang ditemukan lewat sweep berkala memakai
`MailQueue.enqueueOnce`. Kuncinya diklaim di Redis selama 120 hari sebelum job
dibuat, jadi sweep berikutnya tidak mengirim ulang. Kunci selalu memuat hal yang
dibicarakan email itu, misalnya `plan-expiring:<user>:<expiry>:first`. Setelah
user membayar, `plan_expires_at` berubah, jadi pengingat untuk periode berikutnya
tetap terkirim.

**Gagal antre tidak menggagalkan aksi.** Pembatalan, pendaftaran, dan ekspor
tetap berhasil walaupun email gagal masuk antrean. Kegagalannya dicatat di log.

**WhatsApp.** Status "WAHA unavailable" sengaja diabaikan. Artinya kontainer kita
yang mati, bukan nomornya diblokir, dan user tidak perlu melakukan apa pun. Sesi
yang belum pernah tersambung juga diabaikan karena itu masih tahap setup. Selama
satu gangguan, email hanya dikirim sekali.

**Ekspor data.** Ekspor dibuat langsung saat diminta, jadi tidak ada email
"ekspor siap". Sebagai gantinya, email dikirim setelah data diunduh. Email ini
jadi bukti pemenuhan hak akses UU PDP
([06](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/06-privasi-keamanan-pdp.md#4-hak-subjek-data)), sekaligus peringatan kalau
yang mengunduh bukan pemilik akun.

## Yang perlu dicek

- **Tripay.** Belum dipastikan apakah Tripay juga mengirim instruksi pembayaran
  ke `customer_email`. Kalau iya, user menerima dua email untuk satu tagihan VA
  atau retail. Periksa pengaturan notifikasi di dashboard merchant Tripay.
- **Bahasa.** Semua template masih Bahasa Indonesia, termasuk untuk user dengan
  `locale` `en-US`.

Yang **tidak disarankan** lewat email: pengingat, tugas, dan balasan agent.
Semuanya sudah lewat chat, dan email untuk hal harian cepat dianggap spam.
