export const preferences = Object.freeze({
  automatic: true,
  learnDurations: true,
  bufferPercent: 20,
  deadlineWeight: 5,
  goalWeight: 2,
  capacityMinutes: 0,
  catchUp: true,
})

export function estimateEffort(task, records, settings) {
  const observations = settings.learnDurations ? records.filter(record =>
    record.id !== task.id && record.status === 'completed' &&
    record.category === task.category && record.difficulty === task.difficulty &&
    task.category && task.difficulty && Number(record.actual_minutes) > 0
  ).sort((a, b) => String(b.completed_at).localeCompare(String(a.completed_at))).slice(0, 20) : []
  const durations = observations.map(record => Number(record.actual_minutes)).sort((a, b) => a - b)
  const evidence = { count: durations.length, source: 'Recorded task durations', updatedAt: observations[0]?.completed_at ?? null }
  if (Number(task.estimate_minutes) > 0) return { minutes: Number(task.estimate_minutes), confidence: 'user estimate', ...evidence }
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
