export const preferences = Object.freeze({
  automatic: true,
  learnDurations: true,
  bufferPercent: 20,
  deadlineWeight: 5,
  goalWeight: 2,
  capacityMinutes: 0,
  catchUp: true,
})

export function durationCohort(task) {
  return JSON.stringify([task.category, task.difficulty])
}

export function estimateEffort(task, records, settings) {
  const observations = settings.learnDurations ? records.filter(record =>
    record.id !== task.id && record.status === 'completed' &&
    record.category === task.category && record.difficulty === task.difficulty &&
    task.category && task.difficulty && Number(record.actual_minutes) > 0
  ).sort((a, b) => String(b.completed_at).localeCompare(String(a.completed_at))).slice(0, 20) : []
  const durations = observations.map(record => Number(record.actual_minutes)).sort((a, b) => a - b)
  const evidence = { count: durations.length, source: 'Recorded task durations', updatedAt: observations[0]?.completed_at ?? null }
  if (Number(task.estimate_minutes) > 0) return { minutes: Number(task.estimate_minutes), confidence: 'user estimate', ...evidence }
  const correction = Number(settings.durationCorrections?.[durationCohort(task)])
  if (correction > 0) return { minutes: correction, confidence: 'user correction', ...evidence }
  if (durations.length < 3) return { minutes: null, confidence: 'low', ...evidence }
  const middle = Math.floor(durations.length / 2)
  const minutes = durations.length % 2 ? durations[middle] : Math.round((durations[middle - 1] + durations[middle]) / 2)
  return { minutes, confidence: durations.length >= 8 ? 'high' : 'medium', ...evidence }
}

export function classifyDeadline(task) {
  if (!task.due_date) return 'none'
  if (task.deadline_type === 'fixed') return 'fixed'
  if (task.deadline_type === 'flexible') return 'flexible'
  return 'unclassified'
}

export function rankTasks(tasks, goals, date, overrides = {}) {
  const settings = { ...preferences, ...overrides }
  const activeGoals = new Set(goals.filter(goal => !['completed', 'cancelled', 'failed', 'paused'].includes(goal.status)).map(goal => goal.id))
  return tasks.filter(task => !['completed', 'cancelled', 'failed'].includes(task.status)).map(task => {
    const days = (Date.parse(task.due_date?.slice(0, 10)) - Date.parse(date)) / 86400000
    const reasons = []
    let score = 0
    if (days <= 7) {
      const type = classifyDeadline(task)
      score += settings.deadlineWeight * (days <= 1 ? 3 : 1) * (type === 'fixed' ? 2 : 1)
      reasons.push(days < 0 ? 'Due date has passed' : days === 0 ? 'Due today' : `Due in ${days} days`)
    }
    if (activeGoals.has(task.goal_id)) {
      score += settings.goalWeight
      reasons.push('Linked to an active goal')
    }
    return { task, score, reasons, effort: estimateEffort(task, tasks, settings) }
  }).sort((a, b) => b.score - a.score ||
    String(a.task.due_date || '9999').localeCompare(String(b.task.due_date || '9999')) ||
    String(a.task.id).localeCompare(String(b.task.id)))
}

export function planCapacity(ranked, availableMinutes, bufferPercent = 20) {
  const capacity = Math.max(0, Math.floor(availableMinutes * (1 - bufferPercent / 100)))
  let used = 0
  const scheduled = []
  const overflow = []
  const unknown = []
  for (const item of ranked) {
    if (!item.effort.minutes) unknown.push(item)
    else if (used + item.effort.minutes > capacity) overflow.push(item)
    else {
      scheduled.push(item)
      used += item.effort.minutes
    }
  }
  return { capacity, used, scheduled, overflow, unknown }
}

/** Allocate advisory blocks inside an explicit working window, around calendar events. */
export function scheduleAroundCalendar(ranked, events, start, end, bufferPercent = 20) {
  const from = new Date(start).getTime()
  const until = new Date(end).getTime()
  if (!Number.isFinite(from) || !Number.isFinite(until) || from >= until) {
    return { capacity: 0, blocks: [], overflow: ranked, unknown: [] }
  }
  const busy = events.map(event => [
    Math.max(from, Date.parse(event.start_time)),
    Math.min(until, Date.parse(event.end_time)),
  ]).filter(([begin, finish]) => begin < finish).sort(([a], [b]) => a - b)
  const free = []
  let cursor = from
  for (const [begin, finish] of busy) {
    if (begin > cursor) free.push([cursor, begin])
    cursor = Math.max(cursor, finish)
  }
  if (cursor < until) free.push([cursor, until])
  const totalMinutes = free.reduce((sum, [begin, finish]) => sum + (finish - begin) / 60000, 0)
  const capacity = Math.floor(totalMinutes * (1 - Math.min(100, Math.max(0, bufferPercent)) / 100))
  let remaining = capacity
  const blocks = [], overflow = [], unknown = []
  for (const item of ranked) {
    if (!(item.effort.minutes > 0)) { unknown.push(item); continue }
    const duration = item.effort.minutes * 60000
    const slot = free.find(([begin, finish]) => finish - begin >= duration)
    if (!slot || item.effort.minutes > remaining) { overflow.push(item); continue }
    blocks.push({ item, start: new Date(slot[0]).toISOString(), end: new Date(slot[0] + duration).toISOString() })
    slot[0] += duration
    remaining -= item.effort.minutes
  }
  return { capacity, blocks, overflow, unknown }
}

export function recurringBatches(items) {
  const groups = new Map()
  for (const item of items) {
    const { task } = item
    if (task.type !== 'recurring' || !task.category || classifyDeadline(task) === 'fixed') continue
    const key = task.category
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(item)
  }
  return [...groups].filter(([, group]) => group.length > 1)
}

export function summarizeWork(tasks, start, end) {
  const completed = tasks.filter(task => {
    const date = task.completed_at?.slice(0, 10)
    return task.status === 'completed' && date && date >= start && date <= end
  })
  const measured = completed.filter(task => task.actual_minutes > 0 && task.estimate_minutes > 0)
  const error = measured.reduce((sum, task) => sum + Math.abs(task.actual_minutes - task.estimate_minutes), 0)
  return { completed, measured: measured.length, meanError: measured.length ? Math.round(error / measured.length) : null }
}

export function projectTarget(target, actual, daysLeft, minutesPerUnit) {
  const remaining = Math.max(0, target - actual)
  return {
    remaining,
    requiredPerDay: daysLeft > 0 ? remaining / daysLeft : null,
    workloadMinutes: minutesPerUnit > 0 ? remaining * minutesPerUnit : null,
  }
}

export function assessOpportunity(title, goals, schedule) {
  const words = text => (String(text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
    .filter(word => word.length >= 4 && !['with', 'from', 'that', 'this', 'into', 'about', 'your'].includes(word))
  const ideaWords = new Set(words(title))
  const matches = goals.filter(goal =>
    !['completed', 'failed', 'cancelled', 'paused'].includes(goal.status) &&
    words(goal.title).some(word => ideaWords.has(word))
  )
  return {
    matches,
    availableMinutes: schedule ? Math.max(0, schedule.capacity - schedule.used) : null,
    hasUnknownWork: Boolean(schedule?.unknown.length),
  }
}
