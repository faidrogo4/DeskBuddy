// "Mon 09:00" for a save later this week, with the date added once it's further
// out, so an interval save reads as a time and a weekly one says which day.
export const formatScheduleTime = (date: Date, locale: string, now: Date = new Date()): string => {
  const withinWeek = date.getTime() - now.getTime() < 6 * 24 * 60 * 60 * 1000
  const options: Intl.DateTimeFormatOptions = withinWeek
    ? { weekday: 'short', hour: '2-digit', minute: '2-digit' }
    : { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
  try {
    return new Intl.DateTimeFormat(locale, options).format(date)
  } catch {
    // An unrecognised locale tag throws a RangeError; fall back to the default.
    return new Intl.DateTimeFormat(undefined, options).format(date)
  }
}
