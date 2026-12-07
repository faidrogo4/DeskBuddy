// Per-file scheduled autosave: the schedule shapes stored in the data center
// (keyed by absolute pathname) and the wall-clock arithmetic behind them.
// Times are local "HH:MM" strings so a schedule keeps meaning "9:00 here"
// across DST changes and time-zone moves.

export type AutoSaveSchedule =
  | { kind: 'interval'; minutes: number }
  | { kind: 'daily'; time: string }
  // `days` uses Date#getDay numbering: 0 = Sunday … 6 = Saturday.
  | { kind: 'weekly'; days: number[]; time: string }

export type AutoSaveSchedules = Record<string, AutoSaveSchedule>

export const MIN_INTERVAL_MINUTES = 1
export const MAX_INTERVAL_MINUTES = 24 * 60

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/

const parseTime = (time: string): { hours: number; minutes: number } | null => {
  const match = TIME_PATTERN.exec(time)
  if (!match) return null
  return { hours: Number(match[1]), minutes: Number(match[2]) }
}

// Data center values come from disk and may have been hand-edited or written
// by an older build, so everything read back goes through this guard.
export const isValidSchedule = (value: unknown): value is AutoSaveSchedule => {
  if (!value || typeof value !== 'object') return false
  const schedule = value as Record<string, unknown>
  switch (schedule.kind) {
    case 'interval':
      return (
        Number.isInteger(schedule.minutes) &&
        (schedule.minutes as number) >= MIN_INTERVAL_MINUTES &&
        (schedule.minutes as number) <= MAX_INTERVAL_MINUTES
      )
    case 'daily':
      return typeof schedule.time === 'string' && parseTime(schedule.time) !== null
    case 'weekly':
      return (
        typeof schedule.time === 'string' &&
        parseTime(schedule.time) !== null &&
        Array.isArray(schedule.days) &&
        schedule.days.length > 0 &&
        schedule.days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)
      )
    default:
      return false
  }
}

/**
 * The first moment strictly after `from` at which the schedule fires, or null
 * for an invalid schedule. Interval schedules count from `from`, so callers
 * pass the time the schedule started or last fired.
 */
export const nextRunAfter = (schedule: AutoSaveSchedule, from: Date): Date | null => {
  if (!isValidSchedule(schedule)) return null

  if (schedule.kind === 'interval') {
    return new Date(from.getTime() + schedule.minutes * 60_000)
  }

  const parsed = parseTime(schedule.time)
  if (!parsed) return null
  const { hours, minutes } = parsed
  const allowedDays = schedule.kind === 'weekly' ? new Set(schedule.days) : null
  // Eight candidates cover a weekly schedule whose only day is today but whose
  // time has already passed.
  for (let offset = 0; offset <= 7; offset++) {
    const candidate = new Date(from)
    candidate.setDate(from.getDate() + offset)
    candidate.setHours(hours, minutes, 0, 0)
    if (candidate.getTime() <= from.getTime()) continue
    if (allowedDays && !allowedDays.has(candidate.getDay())) continue
    return candidate
  }
  return null
}

// Used to notice that a tab's schedule was edited so its due time is recomputed.
export const scheduleSignature = (schedule: AutoSaveSchedule): string => {
  switch (schedule.kind) {
    case 'interval':
      return `interval:${schedule.minutes}`
    case 'daily':
      return `daily:${schedule.time}`
    case 'weekly':
      return `weekly:${[...schedule.days].sort().join(',')}@${schedule.time}`
  }
}
