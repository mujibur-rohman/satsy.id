import type { UserPersona } from "@/lib/api/types"
import type { SupportedLocale } from "@/lib/i18n"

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
    label: "Ajudan",
    description: "Sigap, elegan, dan sedikit dramatis.",
    sample: "Baik. Bayar listrik besok 09.00 sudah saya siapkan.",
  },
  ramah: {
    value: "ramah",
    label: "Teman Dekat",
    description: "Hangat, peka konteks, dan boleh nyeletuk.",
    sample: "Udah aku pasang buat besok jam 9. Biar nggak mepet lagi.",
  },
  tegas: {
    value: "tegas",
    label: "Teman Nongkrong",
    description: "Sangat casual, banyak slang, dan suka ide receh.",
    sample: "Sip, besok jam 9 gue colek. PLN jangan sampai ngambek.",
  },
}

/** Urutan tampil di Pengaturan: melapor, menemani, menagih. */
export const PERSONA_ROLE_LIST: PersonaRole[] = [
  PERSONA_ROLES.ringkas,
  PERSONA_ROLES.tegas,
  PERSONA_ROLES.ramah,
]

const PERSONA_ROLES_EN: Record<UserPersona, PersonaRole> = {
  ringkas: {
    value: "ringkas",
    label: "Aide",
    description: "Composed, dependable, and subtly dramatic.",
    sample: "Consider it handled. The 9 AM reminder is in place.",
  },
  ramah: {
    value: "ramah",
    label: "Close Friend",
    description: "Warm, context-aware, and gently candid.",
    sample: "I’ve got it for 9 tomorrow, so it won’t get last-minute.",
  },
  tegas: {
    value: "tegas",
    label: "Hangout Friend",
    description: "Very casual, playful, and ready for silly ideas.",
    sample: "Yep, I’ll nudge you at 9. The power company can relax.",
  },
}

export function personaRoleList(locale: SupportedLocale): PersonaRole[] {
  const roles = locale === "en-US" ? PERSONA_ROLES_EN : PERSONA_ROLES
  return [roles.ringkas, roles.tegas, roles.ramah]
}

export function personaLabel(
  persona: UserPersona,
  locale: SupportedLocale = "id-ID"
): string {
  return (locale === "en-US" ? PERSONA_ROLES_EN : PERSONA_ROLES)[persona].label
}
