/**
 * Isi paket dipakai di dua tempat: halaman depan dan layar pilih paket di
 * onboarding. Satu definisi supaya keduanya tidak pernah menjanjikan hal yang
 * berbeda (F11 §2).
 */

export interface PlanCopy {
  name: string
  price: string
  priceNote: string
  features: string[]
}

export const FREE_PLAN: PlanCopy = {
  name: "Gratis",
  price: "Rp0",
  priceNote: "Buat mulai merapikan hari",
  features: [
    "Telegram saja",
    "20 catatan per bulan",
    "10 pengingat aktif",
    "Memori 30 hari",
    "Tanpa lampiran",
  ],
}

export const PRO_PLAN: PlanCopy = {
  name: "Pro",
  price: "Rp29.000",
  priceNote: "per bulan jika lanjut berlangganan",
  features: [
    "Telegram dan WhatsApp",
    "Catatan tanpa batas",
    "Pengingat tanpa batas",
    "Voice note 1 jam per bulan",
    "Memori permanen",
    "Lampiran 2 GB",
  ],
}
