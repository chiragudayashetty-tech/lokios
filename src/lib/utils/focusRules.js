'use client'

import { createClient } from '@/lib/supabase/client'
import { getLocalDateStr } from '@/lib/utils/dates'
import { getAppDateStr } from '@/lib/utils/appDate'
import { habitsScheduledOn } from '@/lib/utils/xpRules'
import { robustAwardXP } from '@/lib/utils/xpFallback'
import { DIFFICULTY_LEVELS } from '@/lib/constants'
import { pushFocusState, upsertTopicNoteRemote, deleteTopicNoteRemote } from '@/lib/utils/focusSync'

const notifyXpChanged = (detail) => {
  if (typeof window === 'undefined') return
  try { window.dispatchEvent(new CustomEvent('lokios:xp-changed', { detail })) } catch {}
}

// ── Phase 2 Caps & Rules ──────────────────────────────────────────────────────
export const BASE_HABIT_SLOTS = 5
export const MAX_HABIT_SLOTS = 10
export const CONSISTENT_DAY_THRESHOLD = 0.8
export const DAYS_PER_HABIT_UNLOCK = 10
export const DAYS_PER_SHIELD = 7

export const MAX_DAILY_TASKS = 3
export const PRIORITY_1_OVERRIDE_PENALTY = 50

export const MAX_MONTHLY_GOALS = 3
export const SUGGESTED_TOPICS = ['Health', 'Work', 'Money', 'Growth', 'Personal']

// ── Safe localStorage helpers ─────────────────────────────────────────────────
const readJson = (key, fallback) => {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

const writeJson = (key, value) => {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

// ── 1. Habit Progressive Unlock (5 → 10 slots) & Streak Freeze Shields ───────
const habitProgKey = (uid) => `lokios_habit_prog_${uid || 'anon'}`

export function getHabitProgStore(userId) {
  const base = readJson(habitProgKey(userId), {})
  return {
    unlockedSlots: Number(base.unlockedSlots) || BASE_HABIT_SLOTS,
    lastCelebratedSlots: Number(base.lastCelebratedSlots) || BASE_HABIT_SLOTS,
    shieldsUsed: Array.isArray(base.shieldsUsed) ? base.shieldsUsed : [],
    shieldsEarnedTotal: Number(base.shieldsEarnedTotal) || 0,
    consistentDates: Array.isArray(base.consistentDates) ? base.consistentDates : [],
  }
}

export function saveHabitProgStore(userId, next) {
  writeJson(habitProgKey(userId), next)
  if (userId) pushFocusState(userId, { habit_prog: next })
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('lokios:focus-rules-changed'))
  }
}

function addDays(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + delta)
  return getLocalDateStr(dt)
}

/**
 * Evaluates consecutive consistent days (80%+ of scheduled active habits done)
 * and persists newly unlocked habit slots (up to 10) and earned Streak Shields.
 */
export function computeHabitProgression(userId, habits = [], logs = [], today = getAppDateStr()) {
  const store = getHabitProgStore(userId)
  const active = habits.filter((h) => h.is_active !== false)
  const shieldsUsedSet = new Set(store.shieldsUsed)

  // Group completed habit ids by date
  const doneByDate = new Map()
  for (const l of logs || []) {
    if (!l.date) continue
    if (l.status && l.status !== 'completed') continue
    if (!doneByDate.has(l.date)) doneByDate.set(l.date, new Set())
    doneByDate.get(l.date).add(l.habit_id)
  }

  const isDayConsistent = (dateStr) => {
    if (shieldsUsedSet.has(dateStr)) return true
    const scheduled = habitsScheduledOn(active, dateStr)
    if (scheduled.length === 0) return false
    const done = doneByDate.get(dateStr) || new Set()
    const count = scheduled.filter((h) => done.has(h.id)).length
    return count / scheduled.length >= CONSISTENT_DAY_THRESHOLD
  }

  // Merge remembered consistent dates (so streaks/shields survive month rollovers)
  const knownConsistent = new Set(store.consistentDates)
  for (const d of doneByDate.keys()) {
    if (isDayConsistent(d)) knownConsistent.add(d)
  }
  for (const d of shieldsUsedSet) knownConsistent.add(d)

  // Count consecutive consistent days ending today (or yesterday if today isn't done yet)
  let streak = 0
  let cursor = today
  const todayDone = active.length > 0 && isDayConsistent(today)
  if (!todayDone) cursor = addDays(today, -1)

  for (let i = 0; i < 365; i++) {
    if (knownConsistent.has(cursor) || isDayConsistent(cursor)) {
      streak += 1
      cursor = addDays(cursor, -1)
    } else {
      break
    }
  }

  const earnedFromStreak = Math.min(MAX_HABIT_SLOTS, BASE_HABIT_SLOTS + Math.floor(streak / DAYS_PER_HABIT_UNLOCK))
  const unlockedSlots = Math.max(store.unlockedSlots, earnedFromStreak)
  const shieldsEarned = Math.max(store.shieldsEarnedTotal, Math.floor(knownConsistent.size / DAYS_PER_SHIELD))
  const shieldsAvailable = Math.max(0, shieldsEarned - store.shieldsUsed.length)
  const newlyUnlocked = unlockedSlots > store.lastCelebratedSlots

  // Next threshold accurately accounts for already-earned slots after a broken streak
  const nextUnlockStreakTarget = (unlockedSlots - BASE_HABIT_SLOTS + 1) * DAYS_PER_HABIT_UNLOCK
  const progressTowardNext = unlockedSlots >= MAX_HABIT_SLOTS
    ? DAYS_PER_HABIT_UNLOCK
    : Math.max(0, Math.min(DAYS_PER_HABIT_UNLOCK, streak - (unlockedSlots - BASE_HABIT_SLOTS) * DAYS_PER_HABIT_UNLOCK))
  const daysToNextSlot = unlockedSlots >= MAX_HABIT_SLOTS ? 0 : Math.max(0, nextUnlockStreakTarget - streak)
  const activeCount = active.length
  const canAddHabit = activeCount < unlockedSlots

  return {
    activeCount,
    unlockedSlots,
    maxSlots: MAX_HABIT_SLOTS,
    canAddHabit,
    slotsRemaining: Math.max(0, unlockedSlots - activeCount),
    streak,
    todayConsistent: todayDone,
    progressTowardNext,
    daysToNextSlot,
    newlyUnlocked,
    shieldsAvailable,
    shieldsUsed: store.shieldsUsed,
    shieldsEarned,
    persistUnlock: () => {
      const latest = getHabitProgStore(userId)
      saveHabitProgStore(userId, {
        ...latest,
        unlockedSlots: Math.max(latest.unlockedSlots, unlockedSlots),
        lastCelebratedSlots: Math.max(latest.lastCelebratedSlots, unlockedSlots),
        shieldsEarnedTotal: Math.max(latest.shieldsEarnedTotal, shieldsEarned),
        consistentDates: Array.from(new Set([...latest.consistentDates, ...knownConsistent])).slice(-400),
      })
    },
    consumeShield: (dateStr = today) => {
      const latest = getHabitProgStore(userId)
      const latestEarned = Math.max(latest.shieldsEarnedTotal, shieldsEarned)
      const latestAvail = Math.max(0, latestEarned - latest.shieldsUsed.length)
      if (latestAvail <= 0 || latest.shieldsUsed.includes(dateStr)) return false
      saveHabitProgStore(userId, {
        ...latest,
        unlockedSlots: Math.max(latest.unlockedSlots, unlockedSlots),
        shieldsEarnedTotal: latestEarned,
        shieldsUsed: [...latest.shieldsUsed, dateStr],
        consistentDates: Array.from(new Set([...latest.consistentDates, ...knownConsistent, dateStr])).slice(-400),
      })
      return true
    },
  }
}

// ── 2. Tasks Rule of 3, Priority #1 Lock, Subtasks & Topic Notes ─────────────
const taskMetaKey = (uid) => `lokios_task_meta_${uid || 'anon'}`

export function getTaskMeta(userId) {
  const base = readJson(taskMetaKey(userId), {})
  return {
    priorities: base.priorities || {},     // taskId -> 1 | 2 | 3
    subtasks: base.subtasks || {},         // taskId -> [{ id, title, done }]
    overrides: base.overrides || {},       // YYYY-MM-DD -> { taskId, reason, penalty, at }
    bonusAwarded: base.bonusAwarded || {}, // taskId -> true
    topics: base.topics || {},             // taskId -> topic string
    goalTopics: base.goalTopics || {},     // goalId -> topic string
    dueTimes: base.dueTimes || {},         // taskId -> HH:mm single timing
  }
}

export function saveTaskMeta(userId, next) {
  writeJson(taskMetaKey(userId), next)
  if (userId) pushFocusState(userId, { task_meta: next })
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('lokios:focus-rules-changed'))
  }
}

export function setTaskPriority(userId, taskId, rank, peerTaskIds = null) {
  const meta = getTaskMeta(userId)
  const nextPriorities = { ...meta.priorities }
  if (!rank) {
    delete nextPriorities[taskId]
  } else {
    const numericRank = Number(rank)
    // Ensure only one task holds each priority rank (#1/#2/#3) within today's tasks
    if (Array.isArray(peerTaskIds)) {
      for (const peerId of peerTaskIds) {
        if (peerId !== taskId && Number(nextPriorities[peerId]) === numericRank) {
          delete nextPriorities[peerId]
        }
      }
    }
    nextPriorities[taskId] = numericRank
  }
  saveTaskMeta(userId, { ...meta, priorities: nextPriorities })
}

export function setTaskTopic(userId, taskId, topic) {
  const meta = getTaskMeta(userId)
  const next = { ...meta.topics }
  const clean = String(topic || '').trim()
  if (!clean) delete next[taskId]
  else next[taskId] = clean
  saveTaskMeta(userId, { ...meta, topics: next })
}

export function setGoalTopic(userId, goalId, topic) {
  const meta = getTaskMeta(userId)
  const next = { ...meta.goalTopics }
  const clean = String(topic || '').trim()
  if (!clean) delete next[goalId]
  else next[goalId] = clean
  saveTaskMeta(userId, { ...meta, goalTopics: next })
}

export function addSubtask(userId, taskId, title) {
  const trimmed = String(title || '').trim()
  if (!trimmed) return
  const meta = getTaskMeta(userId)
  const list = meta.subtasks[taskId] || []
  const next = {
    id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: trimmed,
    done: false,
  }
  saveTaskMeta(userId, {
    ...meta,
    subtasks: { ...meta.subtasks, [taskId]: [...list, next] },
  })
}

export function toggleSubtask(userId, taskId, subtaskId) {
  const meta = getTaskMeta(userId)
  const list = meta.subtasks[taskId] || []
  saveTaskMeta(userId, {
    ...meta,
    subtasks: {
      ...meta.subtasks,
      [taskId]: list.map((s) => (s.id === subtaskId ? { ...s, done: !s.done } : s)),
    },
  })
}

export function deleteSubtask(userId, taskId, subtaskId) {
  const meta = getTaskMeta(userId)
  const list = meta.subtasks[taskId] || []
  saveTaskMeta(userId, {
    ...meta,
    subtasks: {
      ...meta.subtasks,
      [taskId]: list.filter((s) => s.id !== subtaskId),
    },
  })
}

export function dueDateOf(t) {
  if (!t?.due_date) return null
  const raw = String(t.due_date)
  if (raw.includes('T')) return getAppDateStr(new Date(raw))
  return raw.slice(0, 10)
}

/**
 * Returns an open Priority #1 task from a previous day if it has NOT been
 * overridden today with a reason. When non-null, adding new tasks is locked.
 */
export function getOverduePriorityOne(tasks = [], meta, today = getAppDateStr()) {
  if (!meta) return null
  if (meta.overrides?.[today]) return null
  const open = tasks.filter((t) => !['completed', 'failed', 'cancelled'].includes(t.status))
  return open.find((t) => {
    const due = dueDateOf(t)
    return due && due < today && Number(meta.priorities?.[t.id]) === 1
  }) || null
}

export function getTodayTasks(tasks = [], today = getAppDateStr()) {
  return tasks.filter((t) => {
    if (['failed', 'cancelled'].includes(t.status)) return false
    if (t.status === 'completed') {
      return t.completed_at ? getAppDateStr(new Date(t.completed_at)) === today : dueDateOf(t) === today
    }
    return dueDateOf(t) === today
  })
}

/**
 * Applies the -50 XP Priority #1 override penalty and unlocks adding tasks today.
 * Aborts profile decrement if the ledger insert fails (prevents double deductions).
 */
export async function overridePriorityOneWithPenalty(userId, task, reason, today = getAppDateStr()) {
  const meta = getTaskMeta(userId)
  const entry = {
    taskId: task?.id || null,
    taskTitle: task?.title || 'Priority #1 task',
    reason: String(reason || '').trim(),
    penalty: PRIORITY_1_OVERRIDE_PENALTY,
    at: new Date().toISOString(),
  }
  saveTaskMeta(userId, {
    ...meta,
    overrides: { ...meta.overrides, [today]: entry },
  })

  if (!userId) return { ok: true, penalty: PRIORITY_1_OVERRIDE_PENALTY }

  try {
    const sb = createClient()
    const { error: insertErr } = await sb.from('xp_history').insert({
      user_id: userId,
      amount: -PRIORITY_1_OVERRIDE_PENALTY,
      source_type: 'priority_override',
      source_id: `p1_override_${today}_${task?.id || 'x'}`,
      description: `Priority #1 deferred: ${entry.reason.slice(0, 80)}`,
    })
    if (insertErr) {
      console.warn('Priority #1 penalty ledger insert skipped:', insertErr.message)
      return { ok: true, penalty: 0 }
    }
    const { data: prof } = await sb.from('profiles').select('total_xp').eq('id', userId).maybeSingle()
    if (prof) {
      const nextXp = Math.max(0, (Number(prof.total_xp) || 0) - PRIORITY_1_OVERRIDE_PENALTY)
      await sb.from('profiles').update({ total_xp: nextXp }).eq('id', userId)
    }
    notifyXpChanged({
      amount: -PRIORITY_1_OVERRIDE_PENALTY,
      sourceType: 'priority_override',
      source: 'Priority #1 deferred',
      description: entry.reason,
    })
  } catch (err) {
    console.warn('Priority #1 penalty sync warning:', err)
  }

  return { ok: true, penalty: PRIORITY_1_OVERRIDE_PENALTY }
}

/**
 * Awards 2× bonus XP if Priority #1 is completed BEFORE #2 and #3 today.
 */
export async function maybeAwardPriorityOneBonus(userId, completedTask, allTasks, today = getAppDateStr()) {
  if (!userId || !completedTask?.id) return false
  const meta = getTaskMeta(userId)
  if (Number(meta.priorities?.[completedTask.id]) !== 1) return false
  if (meta.bonusAwarded?.[completedTask.id]) return false

  const todays = getTodayTasks(allTasks, today)
  const otherDoneFirst = todays.some(
    (t) => t.id !== completedTask.id && t.status === 'completed' && [2, 3].includes(Number(meta.priorities?.[t.id]))
  )
  if (otherDoneFirst) return false

  const diffKey = String(completedTask.difficulty || 'MEDIUM').toUpperCase()
  const bonusXp = Number(completedTask.xp_reward) || DIFFICULTY_LEVELS?.[diffKey]?.xp || 30
  const ok = await robustAwardXP(
    userId,
    bonusXp,
    'priority_first_bonus',
    `p1_bonus_${completedTask.id}`,
    `2× First-Priority Bonus: ${completedTask.title}`,
    'discipline'
  )
  if (ok) {
    saveTaskMeta(userId, {
      ...meta,
      bonusAwarded: { ...meta.bonusAwarded, [completedTask.id]: true },
    })
  }
  return ok
}

// ── 3. Dedicated Topic Notes ──────────────────────────────────────────────────
const notesKey = (uid) => `lokios_topic_notes_${uid || 'anon'}`

export function getTopicNotes(userId) {
  return readJson(notesKey(userId), [])
}

export function saveTopicNotes(userId, list) {
  writeJson(notesKey(userId), list)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('lokios:focus-rules-changed'))
  }
}

export function addTopicNote(userId, { topic, title, body }) {
  const cleanTopic = String(topic || 'General').trim() || 'General'
  const cleanTitle = String(title || '').trim()
  const cleanBody = String(body || '').trim()
  if (!cleanTitle && !cleanBody) return null
  const list = getTopicNotes(userId)
  const note = {
    id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    topic: cleanTopic,
    title: cleanTitle || cleanBody.slice(0, 40),
    body: cleanBody,
    updatedAt: new Date().toISOString(),
  }
  saveTopicNotes(userId, [note, ...list])
  if (userId) upsertTopicNoteRemote(userId, note)
  return note
}

export function deleteTopicNote(userId, noteId) {
  const list = getTopicNotes(userId)
  saveTopicNotes(userId, list.filter((n) => n.id !== noteId))
  if (userId) deleteTopicNoteRemote(userId, noteId)
}

// ── 4. Monthly Goals Rule of 3 + Month-End Trophy Stamp ──────────────────────
export function currentMonthKey(dateStr = getAppDateStr()) {
  return String(dateStr).slice(0, 7) // YYYY-MM
}

export function monthLabel(monthKey) {
  const [y, m] = String(monthKey).split('-').map(Number)
  if (!y || !m) return monthKey
  return new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' })
}

export function getMonthlyGoalStats(goals = [], monthKey = currentMonthKey()) {
  const goalMonth = (g) => {
    const raw = g.deadline || g.target_date || g.due_date || null
    if (raw) return String(raw).slice(0, 7)
    return g.created_at ? String(g.created_at).slice(0, 7) : null
  }
  const inMonth = goals.filter((g) => goalMonth(g) === monthKey)
  const active = inMonth.filter((g) => !['completed', 'failed', 'cancelled'].includes(g.status))
  const completed = inMonth.filter((g) => g.status === 'completed')
  return {
    monthKey,
    inMonth,
    activeCount: active.length,
    completedCount: completed.length,
    canAddGoal: active.length < MAX_MONTHLY_GOALS,
    slotsRemaining: Math.max(0, MAX_MONTHLY_GOALS - active.length),
    trophyEarned: completed.length >= MAX_MONTHLY_GOALS,
  }
}
