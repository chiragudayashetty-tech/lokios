'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, Lock, Flame, Shield, ChevronDown, ChevronRight, Check, Scale, Moon, Smartphone, PenLine } from 'lucide-react'
import AppShell from '@/components/layout/AppShell'
import WinterLoader from '@/components/ui/WinterLoader'
import HabitUnlockModal from '@/components/ui/HabitUnlockModal'
import SwipeHabitRow from '@/components/today/SwipeHabitRow'
import { useOSSlice } from '@/lib/context/OSContext'
import { getAppDateStr } from '@/lib/utils/appDate'
import { onSettingsChange } from '@/lib/settings'
import { hapticSuccess, hapticTap } from '@/lib/utils/celebrate'
import {
  DAYS_PER_HABIT_UNLOCK,
  computeHabitProgression,
} from '@/lib/utils/focusRules'
import { pullDailyCheckinsRemote, upsertDailyCheckinRemote } from '@/lib/utils/focusSync'

const trackerKey = (uid) => `lokios_daily_track_${uid}`
const reflectKey = (uid) => `lokios_daily_reflection_${uid}`

function readJson(key, fb) {
  if (typeof window === 'undefined' || !key) return fb
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fb
  } catch { return fb }
}

function writeJson(key, val) {
  if (typeof window === 'undefined' || !key) return
  try { localStorage.setItem(key, JSON.stringify(val)) } catch {}
}

function sleepHoursBetween(from, to) {
  if (!from || !to) return null
  const [fh, fm] = from.split(':').map(Number)
  const [th, tm] = to.split(':').map(Number)
  if ([fh, fm, th, tm].some(Number.isNaN)) return null
  let mins = (th * 60 + tm) - (fh * 60 + fm)
  if (mins <= 0) mins += 24 * 60
  return +(mins / 60).toFixed(1)
}

export default function TodayPage() {
  const { user } = useOSSlice('auth')
  const { habits = [], monthLogs = [], cycleHabitState, addHabit, deleteHabit, loading } = useOSSlice('habits')
  const [now, setNow] = useState(() => new Date())
  const today = getAppDateStr(now)

  const [habitTitle, setHabitTitle] = useState('')
  const [addingHabit, setAddingHabit] = useState(false)
  const [busy, setBusy] = useState(() => new Set())
  const [rulesTick, setRulesTick] = useState(0)

  // Tiny collapsed tracker (weight, sleep from→to, bad screen time in hrs)
  const [trackerOpen, setTrackerOpen] = useState(false)
  const [weight, setWeight] = useState('')
  const [sleepFrom, setSleepFrom] = useState('')
  const [sleepTo, setSleepTo] = useState('')
  const [badScreenHrs, setBadScreenHrs] = useState('')
  const [trackerSaved, setTrackerSaved] = useState(false)
  const flashTimer = useRef(null)

  // Simple 1-box daily reflection
  const [reflection, setReflection] = useState('')
  const [refSaved, setRefSaved] = useState(false)

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000)
    const off = onSettingsChange(() => setNow(new Date()))
    const onRules = () => setRulesTick((n) => n + 1)
    window.addEventListener('lokios:focus-rules-changed', onRules)
    return () => {
      clearInterval(t); off(); window.removeEventListener('lokios:focus-rules-changed', onRules)
      if (flashTimer.current) clearTimeout(flashTimer.current)
    }
  }, [])

  // Load tracker & reflection for today
  useEffect(() => {
    if (!user?.id) return
    const map = readJson(trackerKey(user.id), {})
    const e = map[today] || {}
    setWeight(e.weight != null ? String(e.weight) : '')
    setSleepFrom(e.sleepFrom || '')
    setSleepTo(e.sleepTo || '')
    setBadScreenHrs(e.badScreenHrs != null ? String(e.badScreenHrs) : (e.socialMin != null ? String(+(e.socialMin / 60).toFixed(1)) : ''))
    const refs = readJson(reflectKey(user.id), {})
    setReflection(refs[today] || '')

    let cancelled = false
    pullDailyCheckinsRemote(user.id, 7).then((remote) => {
      if (cancelled || !remote || !remote[today]) return
      const r = remote[today]
      if (r.weight != null) setWeight(String(r.weight))
      if (r.socialMin != null) setBadScreenHrs(String(+(r.socialMin / 60).toFixed(1)))
    })
    return () => { cancelled = true }
  }, [user?.id, today])

  const activeHabits = useMemo(() => habits.filter((h) => h.is_active !== false), [habits])
  const todayLogs = useMemo(() => monthLogs.filter((l) => l.date === today), [monthLogs, today])
  const doneIds = useMemo(() => new Set(todayLogs.filter((l) => !l.status || l.status === 'completed').map((l) => l.habit_id)), [todayLogs])
  const skipIds = useMemo(() => new Set(todayLogs.filter((l) => ['rest', 'skipped', 'blocked'].includes(l.status)).map((l) => l.habit_id)), [todayLogs])

  const habitProg = useMemo(
    () => computeHabitProgression(user?.id, habits, monthLogs, today),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user?.id, habits, monthLogs, today, rulesTick]
  )

  // Miss punishment: if user has habits and streak broke (0) without shield, lock adding new habits
  const missedLock = activeHabits.length > 0 && habitProg.streak === 0 && !habitProg.todayConsistent && !habitProg.shieldsUsed.includes(today) && monthLogs.some((l) => l.date < today)
  const habitAddLocked = !habitProg.canAddHabit || missedLock

  const doneCount = activeHabits.filter((h) => doneIds.has(h.id)).length
  const pct = activeHabits.length ? Math.round((doneCount / activeHabits.length) * 100) : 0
  const sleepDur = sleepHoursBetween(sleepFrom, sleepTo)

  const withBusy = async (id, fn) => {
    if (busy.has(id)) return
    setBusy((prev) => new Set(prev).add(id))
    try { await fn() } finally {
      setBusy((prev) => { const n = new Set(prev); n.delete(id); return n })
    }
  }

  const handleAddHabit = async (e) => {
    e.preventDefault()
    const clean = habitTitle.trim()
    if (!clean || habitAddLocked || addingHabit || !addHabit) return
    setAddingHabit(true)
    try {
      const res = await addHabit({ title: clean, time_of_day: 'anytime', xp_per_completion: 25, is_active: true })
      if (!res?.error) {
        hapticTap()
        setHabitTitle('')
      }
    } finally {
      setAddingHabit(false)
    }
  }

  const saveTracker = (e) => {
    e.preventDefault()
    if (!user?.id) return
    const sleepHours = sleepHoursBetween(sleepFrom, sleepTo)
    const socialMin = badScreenHrs === '' ? null : Math.max(0, Math.round(Number(badScreenHrs) * 60))
    const entry = {
      weight: weight === '' ? null : Number(weight),
      sleepFrom: sleepFrom || null,
      sleepTo: sleepTo || null,
      sleep: sleepHours,
      badScreenHrs: badScreenHrs === '' ? null : Number(badScreenHrs),
      socialMin,
      otherMin: null,
      updatedAt: new Date().toISOString(),
    }
    const map = readJson(trackerKey(user.id), {})
    writeJson(trackerKey(user.id), { ...map, [today]: entry })
    upsertDailyCheckinRemote(user.id, today, entry)
    hapticSuccess()
    setTrackerSaved(true)
    if (flashTimer.current) clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setTrackerSaved(false), 1600)
  }

  const saveReflection = (val) => {
    setReflection(val)
    if (!user?.id) return
    const refs = readJson(reflectKey(user.id), {})
    writeJson(reflectKey(user.id), { ...refs, [today]: val })
    setRefSaved(true)
    if (flashTimer.current) clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setRefSaved(false), 1200)
  }

  if (loading && !habits.length) {
    return <AppShell><WinterLoader label="Loading" /></AppShell>
  }

  return (
    <AppShell>
      <div className="page-container" style={{ maxWidth: 640 }}>
        {/* Airy Minimal Header */}
        <header className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="page-title text-2xl sm:text-3xl">Today</h1>
            <p className="page-subtitle mt-0.5">
              {activeHabits.length === 0
                ? 'Start clean. Add your first habit.'
                : `${doneCount} of ${activeHabits.length} done`}
            </p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-semibold text-white tabular-nums leading-none">{pct}%</div>
            <div className="text-[11px] text-zinc-500 mt-1">swipe → done · ← skip</div>
          </div>
        </header>

        {/* Minimal Habit Cap & Streak Bar */}
        <div className="mb-6 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-zinc-300">
              <Flame size={13} color="#fb923c" />
              <b className="text-white tabular-nums">{habitProg.streak}d</b> streak
            </span>
            <span className="inline-flex items-center gap-3 text-zinc-400">
              <span className="tabular-nums">
                <b className="text-white">{habitProg.activeCount}/{habitProg.unlockedSlots}</b> habits
              </span>
              <span className="inline-flex items-center gap-1 text-sky-300 tabular-nums">
                <Shield size={12} /> {habitProg.shieldsAvailable}
              </span>
            </span>
          </div>
          <div className="opal-xp-track">
            <motion.div
              className="opal-xp-fill"
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(100, (habitProg.progressTowardNext / DAYS_PER_HABIT_UNLOCK) * 100)}%` }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
          <div className="flex justify-between text-[11px] text-zinc-500 tabular-nums">
            <span>{habitProg.progressTowardNext}/{DAYS_PER_HABIT_UNLOCK} consistent days (80%+)</span>
            <span>{habitProg.unlockedSlots < habitProg.maxSlots ? `Unlocks slot #${habitProg.unlockedSlots + 1}` : 'Max 10'}</span>
          </div>
        </div>

        {/* Add Habit (strict 5 cap + miss lock) */}
        <form onSubmit={handleAddHabit} className="flex items-center gap-2 mb-5">
          <input
            type="text"
            disabled={habitAddLocked}
            value={habitTitle}
            onChange={(e) => setHabitTitle(e.target.value)}
            placeholder={
              missedLock
                ? 'Hit 80% today to unlock adding habits'
                : !habitProg.canAddHabit
                ? `Limit ${habitProg.unlockedSlots} habits — ${habitProg.daysToNextSlot}d to unlock +1`
                : `Add habit (${habitProg.activeCount}/${habitProg.unlockedSlots})…`
            }
            className="flex-1 min-h-[46px] bg-[#0a0a0d] border border-white/[0.09] rounded-2xl px-4 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-sky-400/60 disabled:opacity-45 disabled:cursor-not-allowed"
          />
          <button type="submit" disabled={habitAddLocked || !habitTitle.trim() || addingHabit} className="opal-3d-btn min-h-[46px] shrink-0">
            {habitAddLocked ? <Lock size={14} /> : <Plus size={16} />}
            Add
          </button>
        </form>

        {/* Flat Swipeable Habits List (NO morning/afternoon/evening) */}
        <div className="space-y-2.5 mb-7">
          {activeHabits.length === 0 ? (
            <div className="opal-3d-card p-8 text-center text-sm text-zinc-500">
              No habits yet. Start small — add up to 5.
            </div>
          ) : (
            activeHabits.map((h) => (
              <SwipeHabitRow
                key={h.id}
                habit={h}
                done={doneIds.has(h.id)}
                skipped={skipIds.has(h.id)}
                canShield={habitProg.shieldsAvailable > 0 && !habitProg.shieldsUsed.includes(today)}
                busy={busy.has(h.id)}
                onComplete={(item) => withBusy(item.id, () => cycleHabitState?.(item.id, today, 'completed'))}
                onUndo={(item) => withBusy(item.id, () => cycleHabitState?.(item.id, today, 'none'))}
                onSkipOrShield={(item) => withBusy(item.id, () => {
                  if (habitProg.shieldsAvailable > 0 && !habitProg.shieldsUsed.includes(today)) {
                    habitProg.consumeShield(today)
                  }
                  return cycleHabitState?.(item.id, today, 'rest')
                })}
                onDelete={(item) => {
                  if (confirm(`Delete habit "${item.title}"?`)) deleteHabit?.(item.id)
                }}
              />
            ))
          )}
        </div>

        {/* Tiny Collapsed Tracker (Weight, Sleep From→To, Bad Screen Time — 0 XP) */}
        <section className="opal-3d-card mb-4 overflow-hidden">
          <button
            type="button"
            onClick={() => { hapticTap(); setTrackerOpen((o) => !o) }}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left"
          >
            <span className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
              {trackerOpen ? <ChevronDown size={15} className="text-sky-400" /> : <ChevronRight size={15} className="text-zinc-500" />}
              Quick log
            </span>
            <span className="text-[11px] text-zinc-500 tabular-nums">
              {weight ? `${weight}kg` : '—'} · {sleepDur != null ? `${sleepDur}h` : '—'} · {badScreenHrs ? `${badScreenHrs}h screen` : '—'}
            </span>
          </button>

          <AnimatePresence initial={false}>
            {trackerOpen && (
              <motion.form
                onSubmit={saveTracker}
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22 }}
                className="overflow-hidden border-t border-white/[0.06]"
              >
                <div className="p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 text-[11px] text-zinc-400">
                      <span className="inline-flex items-center gap-1"><Scale size={11} /> Weight (kg)</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.1"
                        value={weight}
                        onChange={(e) => setWeight(e.target.value)}
                        placeholder="72.0"
                        className="w-full rounded-xl bg-black border border-white/[0.1] px-3 py-2 text-sm text-white tabular-nums focus:outline-none focus:border-sky-400/60"
                      />
                    </label>
                    <label className="space-y-1 text-[11px] text-zinc-400">
                      <span className="inline-flex items-center gap-1"><Smartphone size={11} /> Bad screen (hrs)</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.5"
                        min="0"
                        max="24"
                        value={badScreenHrs}
                        onChange={(e) => setBadScreenHrs(e.target.value)}
                        placeholder="1.5"
                        className="w-full rounded-xl bg-black border border-white/[0.1] px-3 py-2 text-sm text-white tabular-nums focus:outline-none focus:border-orange-400/60"
                      />
                    </label>
                  </div>

                  <div className="space-y-1 text-[11px] text-zinc-400">
                    <span className="inline-flex items-center justify-between w-full">
                      <span className="inline-flex items-center gap-1"><Moon size={11} /> Sleep (from → to)</span>
                      {sleepDur != null && <span className="text-sky-300 tabular-nums">{sleepDur}h</span>}
                    </span>
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="time"
                        value={sleepFrom}
                        onChange={(e) => setSleepFrom(e.target.value)}
                        className="w-full rounded-xl bg-black border border-white/[0.1] px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400/60"
                      />
                      <input
                        type="time"
                        value={sleepTo}
                        onChange={(e) => setSleepTo(e.target.value)}
                        className="w-full rounded-xl bg-black border border-white/[0.1] px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400/60"
                      />
                    </div>
                  </div>

                  <button type="submit" className="opal-3d-btn w-full min-h-[40px] text-xs">
                    {trackerSaved ? <><Check size={14} /> Saved</> : 'Save log (no XP)'}
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </section>

        {/* Single Minimal Daily Reflection */}
        <section className="opal-3d-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
              <PenLine size={13} className="text-sky-400" /> Daily reflection
            </span>
            {refSaved && <span className="text-[11px] text-emerald-400">Saved</span>}
          </div>
          <textarea
            rows={2}
            value={reflection}
            onChange={(e) => saveReflection(e.target.value)}
            placeholder="One line about today…"
            className="w-full resize-none bg-black border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-sky-400/50"
          />
        </section>

        <HabitUnlockModal
          open={habitProg.newlyUnlocked}
          slots={habitProg.unlockedSlots}
          onClose={() => habitProg.persistUnlock()}
        />
      </div>
    </AppShell>
  )
}
