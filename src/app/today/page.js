'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  BookOpen, Wallet, Sun, Sunrise, CloudSun, Sunset, Infinity as InfinityIcon,
  Flame, Sparkles, Plus, Leaf, Lock, Shield
} from 'lucide-react'
import AppShell from '@/components/layout/AppShell'
import WinterLoader from '@/components/ui/WinterLoader'
import Ring from '@/components/ui/Ring'
import NextUpHero from '@/components/today/NextUpHero'
import TimelineSection from '@/components/today/TimelineSection'
import HabitUnlockModal from '@/components/ui/HabitUnlockModal'
import PriorityOverrideModal from '@/components/tasks/PriorityOverrideModal'
import { isVacationDay } from '@/lib/utils/vacation'
import { onSettingsChange } from '@/lib/settings'
import { estimateLabel } from '@/lib/utils/taskEstimate'
import { useOS, useOSSlice } from '@/lib/context/OSContext'
import { createClient } from '@/lib/supabase/client'
import { getAppDateStr, getAppHour, formatTimeOf } from '@/lib/utils/appDate'
import { habitsScheduledOn, PERFECT_DAY_XP } from '@/lib/utils/xpRules'
import { fetchBudgetLogs } from '@/lib/utils/budget'
import { orderWithChains, chainState } from '@/lib/utils/habitChains'
import {
  MAX_DAILY_TASKS,
  DAYS_PER_HABIT_UNLOCK,
  computeHabitProgression,
  getTaskMeta,
  setTaskPriority,
  getOverduePriorityOne,
  getTodayTasks,
  overridePriorityOneWithPenalty,
  maybeAwardPriorityOneBonus,
} from '@/lib/utils/focusRules'

const fmtLogged = (m) => (m >= 60 ? `${+(m / 60).toFixed(1)}h` : `${m}m`)

const PROTOCOLS = [
  { id: 'journal', label: 'Daily journal', href: '/journal', icon: BookOpen },
  { id: 'budget', label: 'Log budget', href: '/budget', icon: Wallet },
]

const SECTIONS = [
  { id: 'morning', label: 'Morning', range: 'Before 12:00', icon: Sunrise, from: 0, to: 12 },
  { id: 'afternoon', label: 'Afternoon', range: '12:00 – 17:00', icon: CloudSun, from: 12, to: 17 },
  { id: 'evening', label: 'Evening', range: 'After 17:00', icon: Sunset, from: 17, to: 48 },
  { id: 'anytime', label: 'Anytime', range: 'Whenever fits', icon: InfinityIcon },
]
const ORDER = { morning: 0, afternoon: 1, evening: 2, anytime: 3 }
const sectionForHour = (h) => (h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening')

function useProtocolStatus(userId, today) {
  const [status, setStatus] = useState(null)
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    const sb = createClient()
    const has = (q) => q.then(({ data }) => (data || []).length > 0).catch(() => false)
    Promise.all([
      has(sb.from('journal_entries').select('id').eq('user_id', userId).eq('date', today).limit(1)),
      fetchBudgetLogs(userId).then(logs => (logs || []).some(l => l.date === today)).catch(() => false),
    ]).then(([journal, budget]) => {
      if (!cancelled) setStatus({ journal, budget })
    })
    return () => { cancelled = true }
  }, [userId, today])
  return status
}

function useTaskBlocks(userId, today) {
  const [blocks, setBlocks] = useState(() => new Map())
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    const start = new Date(`${today}T00:00:00`)
    const end = new Date(start.getTime() + 36 * 3600000)
    createClient().from('calendar_events').select('task_id, start_time').eq('user_id', userId).not('task_id', 'is', null)
      .gte('start_time', start.toISOString()).lt('start_time', end.toISOString())
      .then(({ data, error }) => { if (!cancelled && !error) setBlocks(new Map((data || []).map(b => [b.task_id, b.start_time]))) })
    return () => { cancelled = true }
  }, [userId, today])
  return blocks
}

export default function TodayPage() {
  const { user } = useOSSlice('auth')
  const { habits = [], monthLogs: todayLogs = [], cycleHabitState, addHabit, loading: habitsLoading } = useOSSlice('habits')
  const { tasks = [], addTask, loading: tasksLoading } = useOSSlice('tasks')
  const { completeOperation } = useOS()
  const [now, setNow] = useState(() => new Date())
  const today = getAppDateStr(now)
  const appHour = getAppHour(now)
  const protocols = useProtocolStatus(user?.id, today)
  const blocks = useTaskBlocks(user?.id, today)
  const [busy, setBusy] = useState(() => new Set())
  const [expanded, setExpanded] = useState({})
  const [skipped, setSkipped] = useState([])
  const [quickTitle, setQuickTitle] = useState('')
  const [addingTask, setAddingTask] = useState(false)
  const [habitTitle, setHabitTitle] = useState('')
  const [addingHabit, setAddingHabit] = useState(false)
  const [overrideOpen, setOverrideOpen] = useState(false)
  const [rulesTick, setRulesTick] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000)
    const off = onSettingsChange(() => setNow(new Date()))
    const onRules = () => setRulesTick((n) => n + 1)
    window.addEventListener('lokios:focus-rules-changed', onRules)
    return () => { clearInterval(t); off(); window.removeEventListener('lokios:focus-rules-changed', onRules) }
  }, [])

  const currentSection = sectionForHour(appHour)
  const onVacation = isVacationDay(today)

  const habitProg = useMemo(
    () => computeHabitProgression(user?.id, habits, todayLogs, today),
    [user?.id, habits, todayLogs, today, rulesTick]
  )
  const taskMeta = useMemo(() => getTaskMeta(user?.id), [user?.id, rulesTick])
  const overdueP1 = useMemo(() => getOverduePriorityOne(tasks, taskMeta, today), [tasks, taskMeta, today])
  const todayTasksCount = useMemo(() => getTodayTasks(tasks, today).length, [tasks, today])
  const taskAtCap = todayTasksCount >= MAX_DAILY_TASKS
  const taskAddDisabled = taskAtCap || !!overdueP1

  const handleQuickAdd = async (e) => {
    e.preventDefault()
    const title = quickTitle.trim()
    if (!title || addingTask || taskAddDisabled || !addTask) return
    setAddingTask(true)
    try {
      const todayList = getTodayTasks(tasks, today)
      const usedRanks = new Set(todayList.map((t) => taskMeta.priorities?.[t.id]).filter(Boolean))
      const nextRank = [1, 2, 3].find((r) => !usedRanks.has(r)) || null
      const res = await addTask({
        title,
        due_date: today,
        status: 'pending',
        difficulty: nextRank === 1 ? 'HARD' : 'MEDIUM',
      })
      const createdId = res?.id || res?.data?.id
      if (createdId && !res?.error) {
        if (nextRank) setTaskPriority(user?.id, createdId, nextRank, todayList.map((t) => t.id))
        setQuickTitle('')
      }
    } finally {
      setAddingTask(false)
    }
  }

  const handleAddHabit = async (e) => {
    e.preventDefault()
    const title = habitTitle.trim()
    if (!title || addingHabit || !habitProg.canAddHabit || !addHabit) return
    setAddingHabit(true)
    try {
      await addHabit({ title, time_of_day: 'anytime', xp_per_completion: 25, is_active: true })
      setHabitTitle('')
    } finally {
      setAddingHabit(false)
    }
  }

  const model = useMemo(() => {
    const active = habits.filter(h => h.is_active !== false)
    const scheduled = habitsScheduledOn(active, today)
    const logs = todayLogs.filter(l => l.date === today)
    const doneIds = new Set(logs.filter(l => !l.status || l.status === 'completed').map(l => l.habit_id))
    const failedIds = new Set(logs.filter(l => l.status === 'failed').map(l => l.habit_id))
    const restIds = new Set(logs.filter(l => ['rest', 'blocked', 'skipped'].includes(l.status)).map(l => l.habit_id))
    const dayHabits = scheduled.filter(h => !restIds.has(h.id))
    const chains = chainState(active, logs, today)

    const items = []
    for (const sec of SECTIONS) {
      const inSec = dayHabits.filter(h => (h.time_of_day || 'anytime') === sec.id)
      for (const { habit: h, linked } of orderWithChains(inSec, active)) {
        items.push({
          kind: 'habit',
          id: h.id,
          title: h.title,
          habit: h,
          section: sec.id,
          done: doneIds.has(h.id),
          failed: !doneIds.has(h.id) && failedIds.has(h.id),
          linked,
          chainRun: doneIds.has(h.id) ? chains.run.get(h.id) || 0 : 0,
          sub: `Habit · +${h.xp_per_completion || 25} XP`,
        })
      }
    }

    const due = (t) => (t.due_date ? String(t.due_date).slice(0, 10) : null)
    const open = tasks.filter(t => !['completed', 'failed', 'cancelled'].includes(t.status))
    const dayTasks = [
      ...open.filter(t => due(t) && due(t) <= today),
      ...tasks.filter(t => t.status === 'completed' && t.completed_at && getAppDateStr(new Date(t.completed_at)) === today),
    ]
    for (const t of dayTasks) {
      const block = blocks.get(t.id)
      const late = t.status !== 'completed' && due(t) < today
      const rank = taskMeta.priorities?.[t.id]
      items.push({
        kind: 'task',
        id: t.id,
        title: t.title,
        task: t,
        done: t.status === 'completed',
        failed: false,
        late,
        rank,
        section: block ? sectionForHour(getAppHour(new Date(block))) : 'anytime',
        time: block ? formatTimeOf(block) : null,
        start: block ? new Date(block).getTime() : null,
        sub: `${rank ? `#${rank} · ` : ''}${late ? `due ${due(t)}` : 'today'}${rank === 1 ? ' · 2× XP first' : ''}` + (t.estimate_minutes ? ` · ${estimateLabel(t)}` : t.actual_minutes ? ` · ${fmtLogged(t.actual_minutes)}` : ''),
      })
    }

    for (const p of PROTOCOLS) {
      if (!protocols) break
      items.push({
        kind: 'protocol',
        id: p.id,
        title: p.label,
        href: p.href,
        section: 'evening',
        done: !!protocols[p.id],
        sub: protocols[p.id] ? 'Logged' : 'Quick check-in',
      })
    }

    if (onVacation) {
      for (const it of items) {
        if (!it.done && !it.failed && it.id !== 'budget') {
          it.rest = true
          it.sub = 'Rest day'
        }
      }
    }

    const bySection = Object.fromEntries(SECTIONS.map(s => [s.id, []]))
    for (const it of items) bySection[it.section].push(it)
    for (const id of Object.keys(bySection)) {
      const groups = []
      for (const it of bySection[id]) {
        if (it.linked && groups.length) groups[groups.length - 1].push(it)
        else groups.push([it])
      }
      const key = (g) => ({ done: g.every(x => x.done || x.failed || x.rest) ? 1 : 0, rank: g[0].rank || 99, start: g[0].start ?? Infinity, late: g[0].late ? 0 : 1 })
      bySection[id] = groups
        .map((g, i) => ({ g, i, k: key(g) }))
        .sort((a, b) => (a.k.done - b.k.done) || (a.k.rank - b.k.rank) || (a.k.start - b.k.start) || (a.k.late - b.k.late) || (a.i - b.i))
        .flatMap(x => x.g)
    }

    const pending = items.filter(i => !i.done && !i.failed && !i.rest)
    const candidates = [
      ...pending.filter(i => i.kind === 'task' && i.rank === 1),
      ...pending.filter(i => i.kind === 'task' && i.late && i.rank !== 1),
      ...pending.filter(i => i.kind === 'habit').sort((a, b) => ORDER[a.section] - ORDER[b.section]),
      ...pending.filter(i => i.kind === 'task' && !i.late && i.rank !== 1).sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity)),
      ...pending.filter(i => i.kind === 'protocol'),
    ]

    const habitTotal = dayHabits.length
    const habitDone = dayHabits.filter(h => doneIds.has(h.id)).length
    const counted = items.filter(i => !i.rest).length
    return { items, bySection, candidates, total: counted, done: counted - pending.length, left: pending.length, habitTotal, habitDone }
  }, [habits, todayLogs, tasks, today, blocks, protocols, onVacation, taskMeta])

  const hero = model.candidates.find(c => !skipped.includes(`${c.kind}_${c.id}`)) || model.candidates[0] || null

  const skip = (item) => {
    const key = `${item.kind}_${item.id}`
    const remaining = model.candidates.filter(c => !skipped.includes(`${c.kind}_${c.id}`) && `${c.kind}_${c.id}` !== key)
    setSkipped(remaining.length ? [...skipped, key] : [])
  }

  const withBusy = async (id, fn) => {
    if (busy.has(id)) return
    setBusy(prev => new Set(prev).add(id))
    try { await fn() } finally { setBusy(prev => { const n = new Set(prev); n.delete(id); return n }) }
  }

  const toggleItem = (item) => {
    if (item.kind === 'habit') return withBusy(item.id, () => cycleHabitState?.(item.id, today, item.done || item.failed ? 'none' : 'completed'))
    if (item.kind === 'task' && !item.done) {
      return withBusy(item.id, async () => {
        const updated = await completeOperation?.(item.id)
        if (updated) await maybeAwardPriorityOneBonus(user?.id, item.task, tasks, today)
      })
    }
  }

  const handleOverride = async (reason) => {
    await overridePriorityOneWithPenalty(user?.id, overdueP1, reason, today)
    setOverrideOpen(false)
  }

  if ((habitsLoading || tasksLoading) && !habits.length && !tasks.length) {
    return <AppShell><WinterLoader label="Loading today" /></AppShell>
  }

  const greeting = appHour < 12 ? 'Good morning' : appHour < 17 ? 'Good afternoon' : 'Good evening'
  const pct = model.total ? model.done / model.total : 0
  const allDone = model.total > 0 && model.left === 0
  const phaseOf = (id) => (id === 'anytime' ? 'anytime' : id === currentSection ? 'current' : ORDER[id] < ORDER[currentSection] ? 'past' : 'future')
  const isExpanded = (id) => (id in expanded ? expanded[id] : phaseOf(id) !== 'past')
  const shieldUsedToday = habitProg.shieldsUsed.includes(today)

  return (
    <AppShell>
      <div className="page-container today-page">
        <header className="tdy-head">
          <Ring value={pct} size={74} stroke={7} gradient label={`${Math.round(pct * 100)}% of today done`}>
            <b className="tdy-ring-num">{Math.round(pct * 100)}%</b>
            <span className="tdy-ring-lbl">{model.done}/{model.total}</span>
          </Ring>
          <div className="tdy-head-text">
            <h1 className="page-title flex items-center gap-2.5"><Sun className="text-amber" size={24} /> Today</h1>
            <p className="page-subtitle">
              {greeting} · {model.left ? `${model.left} left to go` : model.total ? 'All done for today!' : 'Clean slate — start small.'}
            </p>
          </div>
        </header>

        {/* Routine caps, streak & shields strip */}
        <div className="today-strip">
          <div className="today-chip">
            <Flame size={14} style={{ color: 'var(--warning)' }} />
            <span>
              <b>{habitProg.streak}d</b> streak · {habitProg.todayConsistent ? '80%+ hit ✓' : 'hit 80% today'}
            </span>
          </div>
          <div className="today-chip">
            <Sparkles size={14} style={{ color: '#FFD166' }} />
            <span>
              <b>{habitProg.activeCount}/{habitProg.unlockedSlots}</b> habit slots
              {habitProg.unlockedSlots < habitProg.maxSlots
                ? ` · ${habitProg.daysToNextSlot}d to unlock +1`
                : ' · max'}
            </span>
          </div>
          <button
            type="button"
            disabled={habitProg.todayConsistent || shieldUsedToday || habitProg.shieldsAvailable <= 0}
            onClick={() => habitProg.consumeShield(today)}
            className="today-chip transition-opacity disabled:opacity-65"
            title={habitProg.shieldsAvailable > 0 ? 'Use a Freeze Shield to protect your streak today' : 'Earn 1 shield every 7 consistent days'}
          >
            <Shield size={14} style={{ color: habitProg.shieldsAvailable > 0 ? '#38bdf8' : 'var(--text-disabled)' }} />
            <span>
              <b>{habitProg.shieldsAvailable}</b> shield{habitProg.shieldsAvailable === 1 ? '' : 's'}
              {shieldUsedToday ? ' · active today' : ''}
            </span>
          </button>
        </div>

        {/* Tiny progressive habit slot bar */}
        {habitProg.unlockedSlots < habitProg.maxSlots && (
          <div className="mb-4 px-1">
            <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.min(100, (habitProg.progressTowardNext / DAYS_PER_HABIT_UNLOCK) * 100)}%`,
                  background: 'var(--accent-gradient)',
                }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 font-mono mt-1">
              <span>{habitProg.progressTowardNext}/{DAYS_PER_HABIT_UNLOCK} consistent days</span>
              <span>Unlocks slot #{habitProg.unlockedSlots + 1} (max {habitProg.maxSlots})</span>
            </div>
          </div>
        )}

        {/* Priority #1 Rollover Lock Banner */}
        {overdueP1 && (
          <div className="mb-4 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2">
              <Lock size={16} className="text-rose-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                  Locked · Yesterday&apos;s #1 task unfinished
                </div>
                <div className="text-sm font-semibold text-white">{overdueP1.title}</div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => completeOperation?.(overdueP1.id)}
                className="btn btn-primary text-xs px-3 py-1.5"
              >
                Complete
              </button>
              <button
                type="button"
                onClick={() => setOverrideOpen(true)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-rose-400/40 text-rose-200 hover:bg-rose-500/20"
              >
                Defer (-50 XP)
              </button>
            </div>
          </div>
        )}

        {/* Quick add Task (Rule of 3 cap) */}
        <form onSubmit={handleQuickAdd} className="flex items-center gap-2 mb-2.5">
          <input
            type="text"
            disabled={taskAddDisabled}
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder={
              overdueP1
                ? 'Locked — complete or defer yesterday’s #1'
                : taskAtCap
                ? `Daily task cap reached (${MAX_DAILY_TASKS}/${MAX_DAILY_TASKS})`
                : `Quick add task (${todayTasksCount}/${MAX_DAILY_TASKS} today)…`
            }
            className="flex-1 bg-white/[0.04] border border-white/[0.09] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber/50 disabled:opacity-45 disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={taskAddDisabled || !quickTitle.trim() || addingTask}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold shrink-0 ${
              taskAddDisabled
                ? 'bg-white/[0.06] text-slate-500 border border-white/[0.08] cursor-not-allowed'
                : 'btn btn-primary'
            }`}
          >
            {taskAddDisabled ? <Lock size={14} /> : <Plus size={15} />}
            Task
          </button>
        </form>

        {/* Quick add Habit (Progressive 5 → 10 cap) */}
        <form onSubmit={handleAddHabit} className="flex items-center gap-2 mb-4">
          <input
            type="text"
            disabled={!habitProg.canAddHabit}
            value={habitTitle}
            onChange={(e) => setHabitTitle(e.target.value)}
            placeholder={
              !habitProg.canAddHabit
                ? `Habit cap reached (${habitProg.activeCount}/${habitProg.unlockedSlots}) — stay consistent ${habitProg.daysToNextSlot}d to unlock +1`
                : `Add routine habit (${habitProg.activeCount}/${habitProg.unlockedSlots} slots)…`
            }
            className="flex-1 bg-white/[0.03] border border-white/[0.08] rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber/40 disabled:opacity-45 disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!habitProg.canAddHabit || !habitTitle.trim() || addingHabit}
            className={`flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold shrink-0 ${
              !habitProg.canAddHabit
                ? 'bg-white/[0.05] text-slate-500 border border-white/[0.08] cursor-not-allowed'
                : 'bg-white/[0.08] hover:bg-white/[0.14] text-white border border-white/[0.1]'
            }`}
          >
            {!habitProg.canAddHabit ? <Lock size={12} /> : <Plus size={13} />}
            Habit
          </button>
        </form>

        {onVacation ? (
          <section className="dg-card dm-vacation">
            <b><Leaf size={15} /> Rest day</b>
            <p className="dg-sub">Habits and tasks are paused today — your streak is safe. Budget still logs normally.</p>
          </section>
        ) : (
          <NextUpHero
            item={hero}
            busy={hero ? busy.has(hero.id) : false}
            onDone={toggleItem}
            onSkip={skip}
            leftCount={model.left}
            allDone={allDone}
          />
        )}

        <div className="tdy-timeline">
          {SECTIONS.map(sec => (
            <TimelineSection
              key={sec.id}
              section={sec}
              items={model.bySection[sec.id]}
              phase={phaseOf(sec.id)}
              expanded={isExpanded(sec.id)}
              onToggleExpand={() => setExpanded(e => ({ ...e, [sec.id]: !isExpanded(sec.id) }))}
              onToggleItem={toggleItem}
              busy={busy}
            />
          ))}
        </div>

        <HabitUnlockModal
          open={habitProg.newlyUnlocked}
          slots={habitProg.unlockedSlots}
          onClose={() => habitProg.persistUnlock()}
        />

        <PriorityOverrideModal
          open={overrideOpen}
          task={overdueP1}
          onClose={() => setOverrideOpen(false)}
          onConfirm={handleOverride}
        />
      </div>
    </AppShell>
  )
}
