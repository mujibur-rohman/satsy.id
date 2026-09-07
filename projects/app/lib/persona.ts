import type { UserPersona } from "@/lib/api/types"

/**
 * Peran yang dinamai tiap kunci persona (F09-usulan §3).
 *
 * Kunci di database tetap `ringkas` / `ramah` / `tegas` karena menggantinya
 * berarti migrasi `user_preferences` demi kata yang tidak pernah dilihat
 * pengguna (F09-usulan §6). Berkas ini satu-satunya tempat jarak antara kunci
 * dan label itu boleh ada — jangan menulis label peran langsung di komponen.
 */
export interface PersonaRole {
  value: UserPersona
  /** Nama peran yang dilihat pengguna. */
  label: string
  /** Siapa dia, bukan seberapa panjang kalimatnya. */
  description: string
  /** Satu kalimat asli. Orang memilih persona dari sampelnya, bukan dari adjektivanya. */
  sample: string
}

export const PERSONA_ROLES: Record<UserPersona, PersonaRole> = {
  ringkas: {
    value: "ringkas",
    label: "Asisten",
    description: "Kayak staf sendiri. Melapor, nggak ngobrol.",
    sample: "Siap. Bayar listrik — besok 09.00, pengingatnya aktif.",
  },
  ramah: {
    value: "ramah",
    label: "Sobat",
    description: "Kayak teman deket. Hangat, tapi nggak bertele-tele.",
    sample: "Sip, bayar listrik besok jam 9 udah aku pegang.",
  },
  tegas: {
    value: "tegas",
    label: "Mandor",
    description:
      "Kayak pengawas. Menghitung, nagih, selalu kasih langkah berikutnya.",
    sample: "Dicatat: besok 09.00. Revisi proposal masih diam 5 hari.",
  },
}

/** Urutan tampil di Pengaturan: melapor, menemani, menagih. */
export const PERSONA_ROLE_LIST: PersonaRole[] = [
  PERSONA_ROLES.ringkas,
  PERSONA_ROLES.ramah,
  PERSONA_ROLES.tegas,
]

export function personaLabel(persona: UserPersona): string {
  return PERSONA_ROLES[persona].label
}
