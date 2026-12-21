'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Target, Plus, Lock, Trophy, Flag, ChevronDown, ChevronRight, Tag, CheckSquare } from 'lucide-react'
import AppShell from '@/components/layout/AppShell'
import WinterLoader from '@/components/ui/WinterLoader'
import MissionCard from '@/components/goals/MissionCard'
import MissionForm from '@/components/goals/MissionForm'
import { useOSSlice } from '@/lib/context/OSContext'
import { useMilestones } from '@/lib/hooks/useMilestones'
import { getLocalDateStr } from '@/lib/utils/dates'
import { progressOf } from '@/lib/utils/missions'
import {
  MAX_MONTHLY_GOALS,
  SUGGESTED_TOPICS,
  currentMonthKey,
  monthLabel,
  getMonthlyGoalStats,
  getTaskMeta,
  setGoalTopic,
} from '@/lib/utils/focusRules'

function endOfMonthStr(monthKey) {
  const [y, m] = monthKey.split('-').map(Number)
  const lastDay = new Date(y, m, 0).getDate()
  return `${monthKey}-${String(lastDay).padStart(2, '0')}`
}

export default function GoalsPage() {
  const { user } = useOSSlice('auth')
  const { goals = [], loading, error, fetchGoals, addGoal } = useOSSlice('goals')
  const { tasks = [] } = useOSSlice('tasks')
  const milestones = useMilestones()
  const today = getLocalDateStr()
  const thisMonth = currentMonthKey(today)
  const [creating, setCreating] = useState(0)
  const [showOther, setShowOther] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const onChange = () => setTick((n) => n + 1)
    window.addEventListener('lokios:focus-rules-changed', onChange)
    return () => window.removeEventListener('lokios:focus-rules-changed', onChange)
  }, [])

  const meta = useMemo(() => getTaskMeta(user?.id), [user?.id, tick])

  const progressById = useMemo(
    () => new Map(goals.map((g) => [g.id, progressOf(g, milestones.list, tasks)])),
    [goals, milestones.list, tasks]
  )
  const extras = goals.length === 0 || 'why' in goals[0]

  const stats = useMemo(() => getMonthlyGoalStats(goals, thisMonth), [goals, thisMonth])
  const monthIds = useMemo(() => new Set(stats.inMonth.map((g) => g.id)), [stats.inMonth])
  const otherGoals = useMemo(() => goals.filter((g) => !monthIds.has(g.id)), [goals, monthIds])

  const atCap = !stats.canAddGoal

  if (error) {
    return (
      <AppShell>
        <div className="page-container">
          <p className="text-muted">{error}</p>
          <button type="button" className="opal-3d-btn" onClick={fetchGoals}>Try again</button>
        </div>
      </AppShell>
    )
  }

  if (loading && !goals.length) {
    return <AppShell><WinterLoader label="Loading goals" /></AppShell>
  }

  return (
    <AppShell>
      <div className="page-container missions-page" style={{ maxWidth: 820 }}>
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
          <div>
            <h1 className="page-title flex items-center gap-2.5">
              <Target className="text-amber" size={24} /> Goals
            </h1>
            <p className="page-subtitle">
              {monthLabel(thisMonth)} · Max <b>{MAX_MONTHLY_GOALS}</b> end-of-month goals.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="px-3.5 py-2 rounded-full text-xs font-bold font-mono border border-white/[0.12] bg-white/[0.05] text-slate-200">
              {stats.activeCount}/{MAX_MONTHLY_GOALS} active
            </span>
            <button
              type="button"
              disabled={atCap}
              onClick={() => setCreating((n) => n + 1)}
              className="opal-3d-btn"
            >
              {atCap ? <Lock size={14} /> : <Plus size={16} />}
              {atCap ? 'Cap 3/3' : 'New goal'}
            </button>
          </div>
        </header>

        {/* Month-End Trophy Stamp */}
        {stats.trophyEarned && (
          <div className="mb-5 opal-3d-card opal-3d-card-accent p-4 flex items-center gap-3.5">
            <div className="opal-gem" style={{ width: 48, height: 48 }}>
              <img
                src="/images/trophy-emblem.jpg"
                alt="Month-End Trophy Stamp"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#d6b97e]">
                Month-End Trophy Stamp · {monthLabel(thisMonth)}
              </div>
              <div className="font-display font-bold text-base text-white">
                3/3 Goals Conquered
              </div>
            </div>
          </div>
        )}

        {/* Current month's 3 goals */}
        {stats.inMonth.length === 0 ? (
          <div className="opal-3d-card p-8 text-center flex flex-col items-center gap-3">
            <div className="opal-gem"><Flag size={18} color="#d6b97e" /></div>
            <p className="text-sm text-slate-300 max-w-xs">
              No goals set for {monthLabel(thisMonth)} yet. Pick up to 3 outcomes worth finishing.
            </p>
            <button type="button" className="opal-3d-btn" onClick={() => setCreating((n) => n + 1)}>
              <Plus size={15} /> Add goal 1 of 3
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {stats.inMonth.map((g) => {
              const pct = Math.max(0, Math.min(100, Math.round(progressById.get(g.id) || 0)))
              const linked = tasks.filter((t) => t.goal_id === g.id)
              const linkedDone = linked.filter((t) => t.status === 'completed').length
              const gTopic = meta.goalTopics?.[g.id] || ''

              return (
                <div key={g.id} className="opal-3d-card p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/goals/${g.id}`} className="font-display font-bold text-base text-white leading-snug hover:text-[#d6b97e] transition-colors">
                      {g.title}
                    </Link>
                    <span className="text-xs font-mono font-bold text-white shrink-0">{pct}%</span>
                  </div>

                  {/* Minimal metallic progress bar */}
                  <div className="opal-xp-track">
                    <div
                      className="opal-xp-fill"
                      style={{
                        width: `${Math.max(3, pct)}%`,
                        transition: 'width 520ms cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300">
                      <Tag size={11} className="text-[#d6b97e]" />
                      <select
                        value={gTopic}
                        onChange={(e) => setGoalTopic(user?.id, g.id, e.target.value)}
                        className="rounded-lg bg-white/[0.06] border border-white/[0.1] px-2 py-1 text-[11px] text-white focus:outline-none focus:border-[#d6b97e]/60"
                      >
                        <option value="">Topic…</option>
                        {SUGGESTED_TOPICS.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    </label>

                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-300 font-mono">
                      <CheckSquare size={12} className="text-emerald-400" />
                      {linkedDone}/{linked.length} tasks
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Existing goals from other months */}
        {otherGoals.length > 0 && (
          <div className="mt-6 pt-4 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => setShowOther((v) => !v)}
              className="opal-tap flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-white"
            >
              {showOther ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              Other / past goals ({otherGoals.length})
            </button>
            {showOther && (
              <div className="ms-grid mt-3">
                {otherGoals.map((g) => (
                  <MissionCard
                    key={g.id}
                    goal={g}
                    progress={progressById.get(g.id) || 0}
                    milestones={milestones.list}
                    tasks={tasks}
                    today={today}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        <MissionForm
          key={`create_${creating}`}
          open={creating > 0}
          extras={extras}
          onClose={() => setCreating(0)}
          onSave={async (payload) => {
            if (atCap) return { error: { message: `Monthly cap reached (${MAX_MONTHLY_GOALS}/${MAX_MONTHLY_GOALS}).` } }
            const withMonthEnd = {
              ...payload,
              deadline: payload.deadline || endOfMonthStr(thisMonth),
            }
            let res = await addGoal(withMonthEnd)
            if (res?.error && 'why' in withMonthEnd && /why|cover|column/i.test(res.error.message || '')) {
              const basics = { ...withMonthEnd }
              delete basics.why
              delete basics.cover
              res = await addGoal(basics)
            }
            return res
          }}
        />
      </div>
    </AppShell>
  )
}
