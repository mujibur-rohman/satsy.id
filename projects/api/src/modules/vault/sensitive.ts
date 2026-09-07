/**
 * F07 §4: satsy notices sensitive data on its own, rather than waiting to be
 * told. F07 §9 sets the bar — around 85% accurate, and wrong in the direction
 * of locking something harmless rather than leaving a NIK in the open, since
 * every automatic marking comes with a one-tap undo and a mistaken lock costs
 * the user one tap.
 *
 * Patterns, not a model. Three reasons: it runs on every save with no token
 * bill, the same input always gives the same answer so a false positive can be
 * reproduced and fixed, and asking a model "is this sensitive?" would send the
 * very content in question to the provider before deciding it should be kept
 * away from them.
 */

export const SENSITIVE_REASONS = [
  'credential',
  'nik',
  'card',
  'npwp',
  'bank_account',
  'passport',
  'medical',
  'asked',
] as const;
export type SensitiveReason = (typeof SENSITIVE_REASONS)[number];

export interface SensitiveMatch {
  reason: SensitiveReason;
  /** What satsy calls the thing when it tells the user why it locked it. */
  label: string;
}

/** The word a reply uses. Indonesian, like everything a user reads. */
export const SENSITIVE_LABELS: Record<SensitiveReason, string> = {
  credential: 'kata sandi atau kode akses',
  nik: 'NIK',
  card: 'nomor kartu',
  npwp: 'NPWP',
  bank_account: 'nomor rekening',
  passport: 'nomor paspor',
  medical: 'catatan medis',
  asked: 'permintaanmu sendiri',
};

/**
 * A run of digits, tolerating the separators people actually type: spaces,
 * dots and dashes inside the number, but not letters around it.
 */
const DIGIT_RUN = /\d[\d .-]{6,24}\d/g;

const CREDENTIAL =
  /\b(password|passwd|kata\s?sandi|sandi|passphrase|pin|otp|cvv|cvc|kode\s?akses|kode\s?otp|api\s?key|secret\s?key|access\s?token|seed\s?phrase)\b\s*(?:nya|ku|:|=|adalah|itu)?\s*[:=]?\s*\S{4,}/i;

const NIK_WORD = /\b(nik|ktp|kependudukan)\b/i;
const CARD_WORD =
  /\b(kartu|kredit|debit|visa|mastercard|master\s?card|atm)\b/i;
const NPWP_WORD = /\bnpwp\b/i;
const BANK_WORD =
  /\b(rekening|no\.?\s?rek|norek|va|virtual\s?account|bca|bni|bri|mandiri|cimb|permata|danamon|btn|bsi|jenius|seabank|blu|gopay|ovo|dana|shopeepay)\b/i;
const PASSPORT = /\b(paspor|passport)\b[^\n]{0,20}?\b([A-Z]{1,2}\d{6,8})\b/i;
const MEDICAL =
  /\b(rekam\s?medis|hasil\s?lab|hasil\s?laborat\w*|diagnosa|diagnosis|hasil\s?rontgen|hasil\s?usg|resep\s?dokter|golongan\s?darah|bpjs\s?kesehatan|kadar\s?(gula|kolesterol))\b/i;
const ASKED =
  /\b(rahasia|rahasiakan|jangan\s?(di)?(sebar|sebut|kasih\s?tau|bagi)|confidential|private\s?banget|sensitif)\b/i;

/**
 * Returns why the text should go in the vault, or null when nothing says so.
 *
 * Order is priority, not convenience. A NIK is checked before a card because
 * both are sixteen digits and roughly one NIK in ten passes the Luhn check by
 * chance — calling somebody's identity number a credit card would be a
 * confusing thing to read in a confirmation.
 */
export function detectSensitive(text: string): SensitiveMatch | null {
  const haystack = text.trim();

  if (!haystack) {
    return null;
  }

  const runs = digitRuns(haystack);

  const reason = ((): SensitiveReason | null => {
    if (CREDENTIAL.test(haystack)) return 'credential';

    if (runs.some(isNik) && (NIK_WORD.test(haystack) || runs.some(looksLikeNik)))
      return 'nik';

    if (runs.some((run) => run.length >= 13 && run.length <= 19 && luhn(run)))
      return 'card';

    if (CARD_WORD.test(haystack) && runs.some((run) => run.length >= 12))
      return 'card';

    if (NPWP_WORD.test(haystack)) return 'npwp';

    if (BANK_WORD.test(haystack) && runs.some((run) => run.length >= 8))
      return 'bank_account';

    if (PASSPORT.test(haystack)) return 'passport';

    if (MEDICAL.test(haystack)) return 'medical';

    if (ASKED.test(haystack)) return 'asked';

    return null;
  })();

  return reason ? { reason, label: SENSITIVE_LABELS[reason] } : null;
}

function digitRuns(text: string): string[] {
  return (text.match(DIGIT_RUN) ?? []).map((run) => run.replace(/\D/g, ''));
}

function isNik(run: string): boolean {
  return run.length === 16;
}

/**
 * A NIK carries the birth date in positions 7..12, and a woman's day of birth
 * is stored plus 40 — so a valid day is 1..31 or 41..71. That is what tells a
 * NIK apart from sixteen digits that happen to be something else, without
 * needing the word "KTP" anywhere near it.
 */
function looksLikeNik(run: string): boolean {
  if (run.length !== 16) return false;

  const day = Number(run.slice(6, 8));
  const month = Number(run.slice(8, 10));

  const validDay = (day >= 1 && day <= 31) || (day >= 41 && day <= 71);
  const validMonth = month >= 1 && month <= 12;
  // A region code never starts with a zero.
  const validRegion = run[0] !== '0';

  return validDay && validMonth && validRegion;
}

function luhn(digits: string): boolean {
  let sum = 0;
  let double = false;

  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let value = digits.charCodeAt(index) - 48;

    if (double) {
      value *= 2;
      if (value > 9) value -= 9;
    }

    sum += value;
    double = !double;
  }

  return sum % 10 === 0;
}
