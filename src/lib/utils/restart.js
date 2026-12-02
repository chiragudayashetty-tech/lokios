// Restart lock: a reset window before a fresh start. Until RESTART_DATE only the
// pages in OPEN_DURING_LOCK work; everything else shows the restart screen. Lock
// days count as rest days (no penalties, no auto-fails, streak paused).
import { getLocalDateStr } from '@/lib/utils/dates'

export const LOCK_FROM = '2026-10-30'
export const RESTART_DATE = '2026-11-01'
export const OPEN_DURING_LOCK = ['/tasks', '/goals', '/budget', '/settings', '/profile']

// Full hiatus: the whole app is closed (nothing open, no XP moves) from HIATUS_FROM
// up to, not including, HIATUS_UNTIL.
export const HIATUS_FROM = '2026-12-01'
export const HIATUS_UNTIL = '2027-01-01'

const inRange = (date, from, until) => !!date && date >= from && date < until
export const OPEN_DURING_HIATUS = ['/budget', '/business']
export const isHiatusOpenPath = (pathname) => OPEN_DURING_HIATUS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
export const isHiatusDay = (date = getLocalDateStr()) => inRange(date, HIATUS_FROM, HIATUS_UNTIL)
const isRestartLockDay = (date) => inRange(date, LOCK_FROM, RESTART_DATE)
export const isLockDay = (date) => isRestartLockDay(date) || (!!date && isHiatusDay(date))

/** Days a deadline is late, not counting hiatus days (a deadline inside the hiatus moves to its end). */
export function daysLate(due, today = getLocalDateStr()) {
  const utc = (s) => Date.parse(`${s}T00:00:00Z`)
  const from = Math.max(utc(due), utc(HIATUS_FROM))
  const until = Math.min(utc(today), utc(HIATUS_UNTIL))
  const paused = Math.max(0, until - from)
  return Math.max(0, Math.round((utc(today) - utc(due) - paused) / 86400000))
}

export function isLockedPath(pathname, today = getLocalDateStr()) {
  if (!isRestartLockDay(today)) return false
  return !OPEN_DURING_LOCK.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

export function daysToRestart(today = getLocalDateStr()) {
  return Math.round((new Date(`${RESTART_DATE}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000)
}
