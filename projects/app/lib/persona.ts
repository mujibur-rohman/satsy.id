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

const PERSONA_ROLES_EN: Record<UserPersona, PersonaRole> = {
  ringkas: {
    value: "ringkas",
    label: "Assistant",
    description: "Like your own staff member. Reports back without chatting.",
    sample: "Done. Pay electricity — tomorrow at 9:00 AM, reminder active.",
  },
  ramah: {
    value: "ramah",
    label: "Buddy",
    description: "Like a close friend. Warm, but never long-winded.",
    sample: "Got it, I’ll hold onto the electricity bill for tomorrow at 9.",
  },
  tegas: {
    value: "tegas",
    label: "Foreman",
    description:
      "Like a supervisor. Counts, follows up, and gives a next step.",
    sample: "Logged: tomorrow, 9:00 AM. The proposal has sat for five days.",
  },
}

export function personaRoleList(locale: SupportedLocale): PersonaRole[] {
  const roles = locale === "en-US" ? PERSONA_ROLES_EN : PERSONA_ROLES
  return [roles.ringkas, roles.ramah, roles.tegas]
}

export function personaLabel(
  persona: UserPersona,
  locale: SupportedLocale = "id-ID"
): string {
  return (locale === "en-US" ? PERSONA_ROLES_EN : PERSONA_ROLES)[persona].label
}
