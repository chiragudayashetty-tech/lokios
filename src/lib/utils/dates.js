/**
 * Simple date formatter.
 * Supported format tokens: YYYY, MM, DD, HH, mm, ss, MMM, MMMM, ddd, dddd
 */
export function getLocalDateStr(date = new Date()) {
  // An invalid date (blank or malformed value in a row) yields '' instead of throwing mid-render
  if (!(date instanceof Date)) date = new Date(date)
  if (Number.isNaN(date.getTime())) return ''
  // "Now" during an extended day (Today → Extend day) still belongs to that day until 04:00
  if (Math.abs(date.getTime() - Date.now()) < 5000) {
    const ext = extendedDayAt(date)
    if (ext) return ext
  }
  return plainDateStr(date)
}

function plainDateStr(date) {
  const offset = date.getTimezoneOffset()
  const local = new Date(date.getTime() - offset * 60 * 1000)
  return local.toISOString().split('T')[0]
}

/** Extend mode: the day stays open until this hour of the next morning, never later. */
export const EXTEND_UNTIL_HOUR = 4

/** The extended day (YYYY-MM-DD) that `now` still belongs to, or '' when none is active. */
export function extendedDayAt(now = new Date()) {
  if (typeof window === 'undefined' || now.getHours() >= EXTEND_UNTIL_HOUR) return ''
  let ext = ''
  try { ext = JSON.parse(localStorage.getItem('lokios_settings') || '{}').extendedDay || '' } catch { return '' }
  if (!ext) return ''
  const y = new Date(now)
  y.setDate(y.getDate() - 1)
  return plainDateStr(y) === ext ? ext : ''
}

export function formatDate(date, format = 'YYYY-MM-DD') {
  const d = new Date(date)
  if (isNaN(d.getTime())) return ''

  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const daysShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const pad = (n) => String(n).padStart(2, '0')

  const tokensMap = {
    YYYY: d.getFullYear(),
    MMMM: months[d.getMonth()],
    MMM: monthsShort[d.getMonth()],
    MM: pad(d.getMonth() + 1),
    dddd: days[d.getDay()],
    ddd: daysShort[d.getDay()],
    DD: pad(d.getDate()),
    HH: pad(d.getHours()),
    mm: pad(d.getMinutes()),
    ss: pad(d.getSeconds())
  }

  return format.replace(/YYYY|MMMM|MMM|MM|dddd|ddd|DD|HH|mm|ss/g, token => tokensMap[token] || token)
}

/**
 * Get start of week (Monday) for a given date.
 */
/** settings.weekStart (1 = Monday, 0 = Sunday), read without importing the settings module. */
function getWeekStartPref() {
  if (typeof window === 'undefined') return 1
  try {
    const v = JSON.parse(localStorage.getItem('lokios_settings') || '{}').weekStart
    return v === 0 ? 0 : 1
  } catch {
    return 1
  }
}

export function getStartOfWeek(date, weekStart = getWeekStartPref()) {
  const d = new Date(date)
  const back = (d.getDay() - weekStart + 7) % 7
  const start = new Date(d)
  start.setDate(d.getDate() - back)
  start.setHours(0, 0, 0, 0)
  return start
}

/**
 * Get end of week (Sunday) for a given date.
 */
export function getEndOfWeek(date) {
  const start = getStartOfWeek(date)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  end.setHours(23, 59, 59, 999)
  return end
}

/**
 * Parses task or goal description to extract core description, completion notes, and failure notes.
 */
export function parseTaskNotes(description = '') {
  if (!description) return { cleanDesc: '', completionNote: '', failureNote: '' }
  let cleanDesc = String(description)
  let completionNote = ''
  let failureNote = ''

  if (cleanDesc.includes('[Completion Note]')) {
    const parts = cleanDesc.split('[Completion Note]')
    cleanDesc = parts[0].trim()
    completionNote = parts[1] ? parts[1].trim() : ''
  }
  if (cleanDesc.includes('[Failure Note]')) {
    const parts = cleanDesc.split('[Failure Note]')
    cleanDesc = parts[0].trim()
    failureNote = parts[1] ? parts[1].trim() : ''
  }
  if (cleanDesc.startsWith('[Category:')) {
    cleanDesc = cleanDesc.replace(/^\[Category:\s*([^\]]+)\]\n\n?/, '').trim()
  }
  if (cleanDesc.startsWith('[Duration:')) {
    cleanDesc = cleanDesc.replace(/^\[Duration:\s*([^\]]+)\]\n\n?/, '').trim()
  }

  return { cleanDesc, completionNote, failureNote }
}

/**
 * Calculates a reliable chronological timestamp for sorting Weekly Debrief work logs
 * based on the cycle date range in the title ("Weekly Debrief: Aug 25 - Aug 31"),
 * falling back to log.date or log.created_at.
 */
export function getDebriefSortTime(log) {
  if (!log) return 0
  const currentYear = new Date().getFullYear()
  const title = String(log.title || '')

  // 1. Extract end date from title range like "Weekly Debrief: Aug 25 - Aug 31"
  const rangeMatch = title.match(/[-–—]\s*([A-Za-z]{3,}\s+\d{1,2}(?:,?\s*\d{4})?|\d{4}-\d{2}-\d{2})/i)
  if (rangeMatch && rangeMatch[1]) {
    let datePart = rangeMatch[1].trim()
    if (!datePart.match(/\d{4}/)) {
      datePart = `${datePart}, ${currentYear}`
    }
    const parsed = new Date(datePart)
    if (!isNaN(parsed.getTime())) {
      parsed.setHours(23, 59, 59, 999)
      return parsed.getTime()
    }
  }

  // 2. Extract start date from title
  const startMatch = title.match(/(?:Weekly Debrief:\s*)([A-Za-z]{3,}\s+\d{1,2}(?:,?\s*\d{4})?|\d{4}-\d{2}-\d{2})/i)
  if (startMatch && startMatch[1]) {
    let datePart = startMatch[1].trim()
    if (!datePart.match(/\d{4}/)) {
      datePart = `${datePart}, ${currentYear}`
    }
    const parsed = new Date(datePart)
    if (!isNaN(parsed.getTime())) {
      return parsed.getTime()
    }
  }

  // 3. Fallback to log.date
  if (log.date) {
    const parsed = new Date(log.date)
    if (!isNaN(parsed.getTime())) {
      return parsed.getTime()
    }
  }

  // 4. Fallback to log.created_at
  if (log.created_at) {
    const parsed = new Date(log.created_at)
    if (!isNaN(parsed.getTime())) {
      return parsed.getTime()
    }
  }

  return 0
}
