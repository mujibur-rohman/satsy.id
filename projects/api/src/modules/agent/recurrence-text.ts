/**
 * Turns the RRULE a tool stores into words for the confirmation card, so
 * users never see "FREQ=DAILY" (catalog gap G6). Unknown shapes fall back to
 * a plain "Berulang" rather than leaking the rule.
 */
const DAYS_ID: Record<string, string> = {
  MO: 'Senin', TU: 'Selasa', WE: 'Rabu', TH: 'Kamis', FR: 'Jumat', SA: 'Sabtu', SU: 'Minggu',
};
const DAYS_EN: Record<string, string> = {
  MO: 'Monday', TU: 'Tuesday', WE: 'Wednesday', TH: 'Thursday', FR: 'Friday', SA: 'Saturday', SU: 'Sunday',
};
const WEEKDAYS = 'FR,MO,TH,TU,WE';

export function recurrenceText(rule: string, until: string | null | undefined, english: boolean, timezone: string): string {
  const parts = Object.fromEntries(
    rule.replace(/^RRULE:/iu, '').split(';').map((p) => p.split('=') as [string, string]),
  );
  const interval = Number(parts.INTERVAL ?? 1);
  const days = (parts.BYDAY ?? '').split(',').filter(Boolean);
  const names = days.map((d) => (english ? DAYS_EN : DAYS_ID)[d.slice(-2)] ?? d);
  let text: string;
  switch (parts.FREQ) {
    case 'DAILY':
      text = interval > 1 ? (english ? `Every ${interval} days` : `Setiap ${interval} hari`) : (english ? 'Every day' : 'Setiap hari');
      break;
    case 'WEEKLY':
      text = [...days].sort().join(',') === WEEKDAYS
        ? (english ? 'Every weekday' : 'Setiap hari kerja (Senin–Jumat)')
        : names.length
          ? (english ? `Every ${names.join(', ')}` : `Setiap ${names.join(', ')}`)
          : (english ? 'Every week' : 'Setiap minggu');
      break;
    case 'MONTHLY':
      text = parts.BYMONTHDAY
        ? (english ? `Monthly on day ${parts.BYMONTHDAY}` : `Tiap tanggal ${parts.BYMONTHDAY}`)
        : (english ? 'Every month' : 'Setiap bulan');
      break;
    case 'YEARLY':
      text = english ? 'Every year' : 'Setiap tahun';
      break;
    default:
      text = english ? 'Repeats' : 'Berulang';
  }
  if (until && Number.isFinite(Date.parse(until))) {
    const date = new Date(until).toLocaleDateString(english ? 'en-US' : 'id-ID', {
      timeZone: timezone, day: 'numeric', month: 'long', year: 'numeric',
    });
    text += english ? ` until ${date}` : ` sampai ${date}`;
  }
  return text;
}
