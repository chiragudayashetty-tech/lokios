'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ChevronDown, Flame, CheckSquare, Target, Activity, Wallet, Lock, ArrowRight
} from 'lucide-react'
import AppShell from '@/components/layout/AppShell'
import FeatureLockCard from '@/components/progress/FeatureLockCard'
import { levelImageFor } from '@/components/ui/CharacterCapsuleHUD'
import { useOSSlice } from '@/lib/context/OSContext'
import { calculateLevel, xpToNextLevel } from '@/lib/utils/xp'
import { getAppDateStr } from '@/lib/utils/appDate'
import {
  computeHabitProgression,
  currentMonthKey,
  getMonthlyGoalStats,
  getTaskMeta,
  getTodayTasks,
  CONSISTENT_DAY_THRESHOLD,
} from '@/lib/utils/focusRules'
import {
  fetchBudgetLogs,
  getLocalDailyBudget,
  isExcludedFromDaily,
  getCategoryById,
} from '@/lib/utils/budget'
import { fetchBusinessExpenses, monthSummary } from '@/lib/utils/businessExpenses'
import { pullDailyCheckinsRemote } from '@/lib/utils/focusSync'

const TIERS = [
  { id: 1, minLevel: 1, label: 'Lv. 1–4', img: '/images/levels/tier-1.jpg' },
  { id: 2, minLevel: 5, label: 'Lv. 5–9', img: '/images/levels/tier-2.jpg' },
  { id: 3, minLevel: 10, label: 'Lv. 10–14', img: '/images/levels/tier-3.jpg' },
  { id: 4, minLevel: 15, label: 'Lv. 15+', img: '/images/levels/tier-4.jpg' },
]

function shiftDate(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + delta)
  return getAppDateStr(dt)
}

function gradeOf(score) {
  if (score >= 90) return { letter: 'S', label: 'Elite' }
  if (score >= 78) return { letter: 'A', label: 'Strong' }
  if (score >= 62) return { letter: 'B', label: 'Steady' }
  if (score >= 45) return { letter: 'C', label: 'Building' }
  return { letter: 'D', label: 'Reset' }
}

function DropdownCard({ id, openId, setOpenId, icon: Icon, title, metric, accent = '#86c5a9', children }) {
  const isOpen = openId === id
  return (
    <div className="opal-3d-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpenId(isOpen ? null : id)}
        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon size={16} style={{ color: accent }} className="shrink-0" />
          <span className="text-sm font-semibold text-[#f2ece4] truncate">{title}</span>
        </span>
        <span className="flex items-center gap-2.5 shrink-0">
          <span className="text-xs font-mono font-bold tabular-nums" style={{ color: accent }}>
            {metric}
          </span>
          <ChevronDown
            size={15}
            className={`text-[#838c87] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-t border-white/[0.06]"
          >
            <div className="p-4 space-y-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function ProgressPage() {
  const { user } = useOSSlice('auth')
  const { profile } = useOSSlice('profile')
  const { habits = [], monthLogs = [] } = useOSSlice('habits')
  const { tasks = [] } = useOSSlice('tasks')
  const { goals = [] } = useOSSlice('goals')

  const [openId, setOpenId] = useState(null)
  const [tick, setTick] = useState(0)
  const [budgetLogs, setBudgetLogs] = useState([])
  const [bizExpenses, setBizExpenses] = useState([])
  const [checkins, setCheckins] = useState({})

  const today = getAppDateStr()
  const thisMonth = currentMonthKey(today)

  useEffect(() => {
    const onChange = () => setTick((n) => n + 1)
    window.addEventListener('lokios:focus-rules-changed', onChange)
    return () => window.removeEventListener('lokios:focus-rules-changed', onChange)
  }, [])

  // Load budget, business, and body tracker data for smart analytics
  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    fetchBudgetLogs(user.id).then((rows) => { if (!cancelled) setBudgetLogs(rows || []) }).catch(() => {})
    fetchBusinessExpenses(user.id).then((res) => { if (!cancelled) setBizExpenses(res?.rows || []) }).catch(() => {})

    // Load local check-ins first, then merge Supabase remote
    let localMap = {}
    try {
      const raw = localStorage.getItem(`lokios_daily_track_${user.id}`)
      if (raw) localMap = JSON.parse(raw)
    } catch {}
    setCheckins(localMap)
    pullDailyCheckinsRemote(user.id, 14).then((remote) => {
      if (!cancelled && remote) setCheckins({ ...localMap, ...remote })
    }).catch(() => {})

    return () => { cancelled = true }
  }, [user?.id, tick])

  // ── 1. Habits analytics ────────────────────────────────────────────────────
  const activeHabits = useMemo(() => habits.filter((h) => h.is_active !== false), [habits])
  const habitProg = useMemo(
    () => computeHabitProgression(user?.id, habits, monthLogs, today),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user?.id, habits, monthLogs, today, tick]
  )

  const habit7Days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const date = shiftDate(today, -(6 - i))
      const doneCount = monthLogs.filter((l) => l.date === date && (!l.status || l.status === 'completed')).length
      const rate = activeHabits.length ? Math.min(1, doneCount / activeHabits.length) : 0
      return { date, doneCount, rate, hit: activeHabits.length > 0 && rate >= CONSISTENT_DAY_THRESHOLD }
    })
  }, [monthLogs, activeHabits.length, today])

  const habitRate = useMemo(() => {
    if (!activeHabits.length) return 0
    const avg = habit7Days.reduce((s, d) => s + d.rate, 0) / habit7Days.length
    return Math.round(avg * 100)
  }, [habit7Days, activeHabits.length])

  // ── 2. Tasks analytics ─────────────────────────────────────────────────────
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const meta = useMemo(() => getTaskMeta(user?.id), [user?.id, tick])
  const todayTasks = useMemo(() => getTodayTasks(tasks, today), [tasks, today])
  const todayDoneTasks = todayTasks.filter((t) => t.status === 'completed').length

  const last7TaskStats = useMemo(() => {
    const start = shiftDate(today, -6)
    const relevant = tasks.filter((t) => {
      if (t.status === 'cancelled') return false
      const d = t.due_date ? String(t.due_date).slice(0, 10) : (t.created_at ? String(t.created_at).slice(0, 10) : null)
      return d && d >= start && d <= today
    })
    const completed = relevant.filter((t) => t.status === 'completed')
    const p1 = relevant.filter((t) => Number(meta.priorities?.[t.id]) === 1)
    const p1Done = p1.filter((t) => t.status === 'completed').length
    const rate = relevant.length ? Math.round((completed.length / relevant.length) * 100) : (todayTasks.length ? Math.round((todayDoneTasks / todayTasks.length) * 100) : 0)
    return { total: relevant.length, done: completed.length, p1Total: p1.length, p1Done, rate }
  }, [tasks, today, meta, todayTasks.length, todayDoneTasks])

  // ── 3. Goals analytics (85% auto-cap rule) ─────────────────────────────────
  const goalStats = useMemo(() => getMonthlyGoalStats(goals, thisMonth), [goals, thisMonth])
  const goalRate = useMemo(() => {
    if (!goalStats.inMonth.length) return 0
    const sum = goalStats.inMonth.reduce((acc, g) => {
      if (g.status === 'completed') return acc + 100
      const linked = tasks.filter((t) => t.goal_id === g.id && t.status !== 'cancelled' && t.status !== 'failed')
      if (!linked.length) return acc
      const done = linked.filter((t) => t.status === 'completed').length
      return acc + Math.min(85, Math.round((done / linked.length) * 85))
    }, 0)
    return Math.round(sum / goalStats.inMonth.length)
  }, [goalStats, tasks])

  // ── 4. Weight, Sleep & Bad Screen analytics ────────────────────────────────
  const body7Days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const date = shiftDate(today, -i)
      return { date, ...(checkins[date] || {}) }
    })
  }, [checkins, today])

  const bodyAvg = useMemo(() => {
    const avg = (vals) => {
      const ok = vals.filter((v) => v != null && !Number.isNaN(Number(v))).map(Number)
      return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null
    }
    const weights = body7Days.filter((r) => r.weight != null).map((r) => Number(r.weight))
    const weightDelta = weights.length >= 2 ? +(weights[0] - weights[weights.length - 1]).toFixed(1) : null
    return {
      weight: avg(body7Days.map((r) => r.weight)),
      weightDelta,
      sleep: avg(body7Days.map((r) => r.sleep)),
      badScreen: avg(body7Days.map((r) => (r.badScreenHrs != null ? r.badScreenHrs : (r.socialMin != null ? r.socialMin / 60 : null)))),
    }
  }, [body7Days])

  // ── 5. Budget analytics (Personal + Business) ──────────────────────────────
  const dailyLimit = user?.id ? (getLocalDailyBudget(user.id) || 500) : 500
  const budgetStats = useMemo(() => {
    const todayRows = budgetLogs.filter((l) => l.date === today && !isExcludedFromDaily(l))
    const monthRows = budgetLogs.filter((l) => String(l.date || '').slice(0, 7) === thisMonth)
    const todaySpend = todayRows.reduce((s, l) => s + (parseFloat(l.amount) || 0), 0)
    const monthSpend = monthRows.reduce((s, l) => s + (parseFloat(l.amount) || 0), 0)

    const byCat = {}
    for (const r of monthRows) {
      const cid = r.category || 'other'
      byCat[cid] = (byCat[cid] || 0) + (parseFloat(r.amount) || 0)
    }
    const topCatEntry = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0]
    const topCat = topCatEntry ? { name: getCategoryById(topCatEntry[0])?.shortLabel || topCatEntry[0], amount: topCatEntry[1] } : null

    const bizMonth = monthSummary(bizExpenses, thisMonth)?.total || 0

    // Budget adherence: 100% if under/at daily limit, decreases proportionally if over
    const adherence = dailyLimit > 0
      ? Math.max(0, Math.min(100, Math.round(todaySpend <= dailyLimit ? 100 : (dailyLimit / todaySpend) * 100)))
      : 100

    return { todaySpend, monthSpend, bizMonth, adherence, topCat }
  }, [budgetLogs, bizExpenses, today, thisMonth, dailyLimit])

  // ── Smart Composite Execution Score Formula ────────────────────────────────
  // 35% Habit Rate + 25% Task Rate + 25% Goal Rate + 15% Budget Adherence
  const compositeScore = Math.round(
    0.35 * habitRate +
    0.25 * last7TaskStats.rate +
    0.25 * goalRate +
    0.15 * budgetStats.adherence
  )
  const grade = gradeOf(compositeScore)

  const totalXp = Math.max(0, Number(profile?.total_xp) || 0)
  const level = calculateLevel(totalXp)
  const xpProg = xpToNextLevel(totalXp)
  const xpPct = Math.max(3, Math.min(100, Math.round(xpProg.percentage)))

  return (
    <AppShell>
      <div className="page-container" style={{ maxWidth: 680 }}>
        <header className="mb-5">
          <h1 className="page-title text-2xl sm:text-3xl">Progress</h1>
          <p className="page-subtitle mt-0.5">Smart score, rates &amp; tracking — tap any row to expand.</p>
        </header>

        {/* Hero: Composite Score + Level */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="opal-3d-card opal-3d-card-accent p-5 mb-4 space-y-4"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-14 h-14 rounded-2xl overflow-hidden border border-[#86c5a9]/35 shrink-0 bg-[#0d1112]">
                <img src={levelImageFor(level)} alt={`Level ${level}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#86c5a9]">
                  Execution Score
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-[#f2ece4] tabular-nums">{compositeScore}</span>
                  <span className="text-xs text-[#838c87] font-mono">/ 100 · {grade.label}</span>
                </div>
              </div>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-[#86c5a9]/15 border border-[#86c5a9]/35 flex items-center justify-center text-xl font-bold text-[#86c5a9] shrink-0">
              {grade.letter}
            </div>
          </div>

          {/* Transparent formula breakdown */}
          <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] font-mono">
            <div className="rounded-xl bg-black/25 py-2 border border-white/[0.06]">
              <div className="text-[#f2ece4] font-bold">{habitRate}%</div>
              <div className="text-[#838c87]">Habits ×.35</div>
            </div>
            <div className="rounded-xl bg-black/25 py-2 border border-white/[0.06]">
              <div className="text-[#f2ece4] font-bold">{last7TaskStats.rate}%</div>
              <div className="text-[#838c87]">Tasks ×.25</div>
            </div>
            <div className="rounded-xl bg-black/25 py-2 border border-white/[0.06]">
              <div className="text-[#f2ece4] font-bold">{goalRate}%</div>
              <div className="text-[#838c87]">Goals ×.25</div>
            </div>
            <div className="rounded-xl bg-black/25 py-2 border border-white/[0.06]">
              <div className="text-[#f2ece4] font-bold">{budgetStats.adherence}%</div>
              <div className="text-[#838c87]">Budget ×.15</div>
            </div>
          </div>

          {/* Compact Level XP Bar */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] font-mono text-[#b9beb9]">
              <span>Level {level} · {totalXp.toLocaleString()} XP</span>
              <span>{xpProg.current.toLocaleString()} / {xpProg.required.toLocaleString()}</span>
            </div>
            <div className="opal-xp-track">
              <div className="opal-xp-fill" style={{ width: `${xpPct}%` }} />
            </div>
          </div>
        </motion.section>

        {/* Smart Collapsible Dropdowns */}
        <div className="space-y-2.5">
          {/* 1. Habits Rate */}
          <DropdownCard
            id="habits" openId={openId} setOpenId={setOpenId}
            icon={Flame} title="Habits & consistency" metric={`${habitRate}% · ${habitProg.streak}d`} accent="#e69a5b"
          >
            <div className="flex justify-between text-xs text-[#b9beb9]">
              <span>Slots used: <b className="text-[#f2ece4]">{habitProg.activeCount}/{habitProg.unlockedSlots}</b></span>
              <span>Shields: <b className="text-[#86c5a9]">{habitProg.shieldsAvailable}</b></span>
            </div>
            <div className="grid grid-cols-7 gap-1.5 pt-1">
              {habit7Days.map((d) => (
                <div key={d.date} className="text-center space-y-1">
                  <div
                    className={`h-7 rounded-lg flex items-center justify-center text-[10px] font-mono font-bold border ${
                      d.hit
                        ? 'bg-[#86c5a9]/20 border-[#86c5a9]/40 text-[#86c5a9]'
                        : 'bg-black/25 border-white/[0.06] text-[#838c87]'
                    }`}
                  >
                    {Math.round(d.rate * 100)}
                  </div>
                  <div className="text-[9px] text-[#838c87]">{d.date.slice(8)}</div>
                </div>
              ))}
            </div>
          </DropdownCard>

          {/* 2. Tasks Rate */}
          <DropdownCard
            id="tasks" openId={openId} setOpenId={setOpenId}
            icon={CheckSquare} title="Tasks rate" metric={`${last7TaskStats.rate}% · ${todayDoneTasks}/${todayTasks.length}`} accent="#86c5a9"
          >
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-black/25 p-2.5 border border-white/[0.06]">
                <div className="font-mono font-bold text-[#f2ece4]">{last7TaskStats.done}/{last7TaskStats.total}</div>
                <div className="text-[10px] text-[#838c87]">7-day done</div>
              </div>
              <div className="rounded-xl bg-black/25 p-2.5 border border-white/[0.06]">
                <div className="font-mono font-bold text-[#e69a5b]">{last7TaskStats.p1Done}/{last7TaskStats.p1Total}</div>
                <div className="text-[10px] text-[#838c87]">Priority #1</div>
              </div>
              <div className="rounded-xl bg-black/25 p-2.5 border border-white/[0.06]">
                <div className="font-mono font-bold text-[#86c5a9]">{todayDoneTasks}/3</div>
                <div className="text-[10px] text-[#838c87]">Today</div>
              </div>
            </div>
          </DropdownCard>

          {/* 3. Goals Rate */}
          <DropdownCard
            id="goals" openId={openId} setOpenId={setOpenId}
            icon={Target} title="Goals rate" metric={`${goalRate}% · ${goalStats.completedCount}/3`} accent="#86c5a9"
          >
            <p className="text-xs text-[#838c87]">
              Monthly rule of 3 — tasks auto-fill to 85%; you confirm 100%.
            </p>
            <div className="space-y-2">
              {goalStats.inMonth.length === 0 ? (
                <div className="text-xs text-[#838c87]">No goals set for this month.</div>
              ) : (
                goalStats.inMonth.map((g) => {
                  const linked = tasks.filter((t) => t.goal_id === g.id && t.status !== 'cancelled' && t.status !== 'failed')
                  const done = linked.filter((t) => t.status === 'completed').length
                  const pct = g.status === 'completed' ? 100 : (linked.length ? Math.min(85, Math.round((done / linked.length) * 85)) : 0)
                  return (
                    <div key={g.id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-[#f2ece4] truncate">{g.title}</span>
                        <span className="font-mono text-[#86c5a9] shrink-0">{pct}%</span>
                      </div>
                      <div className="opal-xp-track">
                        <div className="opal-xp-fill" style={{ width: `${Math.max(2, pct)}%` }} />
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </DropdownCard>

          {/* 4. Body & Recovery (Weight, Sleep, Bad Screen) */}
          <DropdownCard
            id="body" openId={openId} setOpenId={setOpenId}
            icon={Activity} title="Weight, sleep & screen" metric={bodyAvg.sleep != null ? `${bodyAvg.sleep.toFixed(1)}h sleep` : 'Log on Today'} accent="#e69a5b"
          >
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-black/25 p-2.5 border border-white/[0.06]">
                <div className="font-mono font-bold text-[#f2ece4]">
                  {bodyAvg.weight != null ? `${bodyAvg.weight.toFixed(1)}kg` : '—'}
                </div>
                <div className="text-[10px] text-[#838c87]">
                  7d avg {bodyAvg.weightDelta != null ? `(${bodyAvg.weightDelta > 0 ? '+' : ''}${bodyAvg.weightDelta})` : ''}
                </div>
              </div>
              <div className="rounded-xl bg-black/25 p-2.5 border border-white/[0.06]">
                <div className="font-mono font-bold text-[#86c5a9]">
                  {bodyAvg.sleep != null ? `${bodyAvg.sleep.toFixed(1)}h` : '—'}
                </div>
                <div className="text-[10px] text-[#838c87]">Avg sleep</div>
              </div>
              <div className="rounded-xl bg-black/25 p-2.5 border border-white/[0.06]">
                <div className="font-mono font-bold text-[#e69a5b]">
                  {bodyAvg.badScreen != null ? `${bodyAvg.badScreen.toFixed(1)}h` : '—'}
                </div>
                <div className="text-[10px] text-[#838c87]">Bad screen</div>
              </div>
            </div>
            <div className="divide-y divide-white/[0.05] text-[11px] font-mono">
              {body7Days.slice(0, 5).map((r) => {
                const scr = r.badScreenHrs != null ? `${r.badScreenHrs}h` : (r.socialMin != null ? `${+(r.socialMin / 60).toFixed(1)}h` : '—')
                return (
                  <div key={r.date} className="py-1.5 flex justify-between text-[#b9beb9]">
                    <span>{r.date.slice(5)}</span>
                    <span>{r.weight != null ? `${r.weight}kg` : '—'}</span>
                    <span>{r.sleep != null ? `${r.sleep}h` : '—'}</span>
                    <span className="text-[#e69a5b]">{scr}</span>
                  </div>
                )
              })}
            </div>
          </DropdownCard>

          {/* 5. Budget Snapshot (Personal + Business) */}
          <DropdownCard
            id="budget" openId={openId} setOpenId={setOpenId}
            icon={Wallet} title="Budget analysis" metric={`${budgetStats.adherence}%`} accent="#86c5a9"
          >
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-black/25 p-2.5 border border-white/[0.06]">
                <div className="font-mono font-bold text-[#f2ece4]">₹{Math.round(budgetStats.todaySpend)}</div>
                <div className="text-[10px] text-[#838c87]">Today / ₹{dailyLimit}</div>
              </div>
              <div className="rounded-xl bg-black/25 p-2.5 border border-white/[0.06]">
                <div className="font-mono font-bold text-[#e69a5b]">₹{Math.round(budgetStats.monthSpend)}</div>
                <div className="text-[10px] text-[#838c87]">Personal mo</div>
              </div>
              <div className="rounded-xl bg-black/25 p-2.5 border border-white/[0.06]">
                <div className="font-mono font-bold text-[#86c5a9]">₹{Math.round(budgetStats.bizMonth)}</div>
                <div className="text-[10px] text-[#838c87]">Business mo</div>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-[#b9beb9]">
              <span>Top category: <b className="text-[#f2ece4]">{budgetStats.topCat ? `${budgetStats.topCat.name} (₹${Math.round(budgetStats.topCat.amount)})` : '—'}</b></span>
              <Link href="/budget" className="inline-flex items-center gap-1 text-[#86c5a9] font-semibold">
                Open <ArrowRight size={12} />
              </Link>
            </div>
          </DropdownCard>

          {/* 6. Level Evolution & Feature Freeze Gate */}
          <DropdownCard
            id="evolution" openId={openId} setOpenId={setOpenId}
            icon={Lock} title="Level evolution & feature gate" metric={`Lv. ${level}`} accent="#86c5a9"
          >
            <div className="grid grid-cols-4 gap-2">
              {TIERS.map((tier) => {
                const unlocked = level >= tier.minLevel
                return (
                  <div key={tier.id} className="flex flex-col items-center gap-1">
                    <div className={`relative w-full aspect-square rounded-xl overflow-hidden border ${unlocked ? 'border-[#86c5a9]/45' : 'border-white/[0.06]'}`}>
                      <img
                        src={tier.img}
                        alt={tier.label}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          filter: unlocked ? 'none' : 'grayscale(1) brightness(0.35)',
                        }}
                      />
                      {!unlocked && (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <Lock size={13} className="text-[#f2ece4]/60" />
                        </div>
                      )}
                    </div>
                    <span className={`text-[10px] font-mono ${unlocked ? 'text-[#86c5a9]' : 'text-[#838c87]'}`}>{tier.label}</span>
                  </div>
                )
              })}
            </div>
            <div className="pt-2">
              <FeatureLockCard userId={user?.id} totalXp={totalXp} />
            </div>
          </DropdownCard>
        </div>
      </div>
    </AppShell>
  )
}
