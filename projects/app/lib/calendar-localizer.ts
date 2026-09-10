import { format, getDay, parse, startOfWeek } from "date-fns"
import { enUS, id } from "date-fns/locale"
import { dateFnsLocalizer, type Formats } from "react-big-calendar"

/**
 * Monday first, in both languages. `enUS` starts its week on Sunday, and a
 * grid that moves its first column when the interface language changes is a
 * grid nobody trusts.
 */
const mondayFirst = (locale: typeof id) => ({
  ...locale,
  options: { ...locale.options, weekStartsOn: 1 as const },
})

export const calendarLocalizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek,
  getDay,
  locales: {
    "id-ID": mondayFirst(id),
    "en-US": mondayFirst(enUS),
  },
})

/**
 * Twenty-four hour time everywhere, which is how Indonesian schedules are
 * written and what the rest of the dashboard already shows.
 */
export const calendarFormats: Formats = {
  timeGutterFormat: "HH:mm",
  eventTimeRangeFormat: ({ start, end }, culture, localizer) =>
    `${localizer?.format(start, "HH:mm", culture)} – ${localizer?.format(end, "HH:mm", culture)}`,
  selectRangeFormat: ({ start, end }, culture, localizer) =>
    `${localizer?.format(start, "HH:mm", culture)} – ${localizer?.format(end, "HH:mm", culture)}`,
  agendaTimeFormat: "HH:mm",
  agendaTimeRangeFormat: ({ start, end }, culture, localizer) =>
    `${localizer?.format(start, "HH:mm", culture)} – ${localizer?.format(end, "HH:mm", culture)}`,
  dayFormat: "EEE d",
  weekdayFormat: "EEE",
  agendaDateFormat: "EEE, d MMM",
  monthHeaderFormat: "MMMM yyyy",
}

export function calendarMessages(english: boolean) {
  return {
    date: english ? "Date" : "Tanggal",
    time: english ? "Time" : "Waktu",
    event: english ? "Event" : "Acara",
    allDay: english ? "All day" : "Seharian",
    week: english ? "Week" : "Minggu",
    day: english ? "Day" : "Hari",
    month: english ? "Month" : "Bulan",
    previous: english ? "Back" : "Sebelumnya",
    next: english ? "Next" : "Berikutnya",
    today: english ? "Today" : "Hari ini",
    agenda: english ? "Agenda" : "Agenda",
    noEventsInRange: english
      ? "Nothing scheduled in this range."
      : "Tidak ada acara pada rentang ini.",
    showMore: (count: number) =>
      english ? `+${count} more` : `+${count} lagi`,
  }
}
