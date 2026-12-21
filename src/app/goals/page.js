'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Target, Plus, Lock, Check, Flag, ChevronDown, ChevronRight, Tag, CheckSquare } from 'lucide-react'
import AppShell from '@/components/layout/AppShell'
import WinterLoader from '@/components/ui/WinterLoader'
import MissionCard from '@/components/goals/MissionCard'
import MissionForm from '@/components/goals/MissionForm'
import { useOSSlice } from '@/lib/context/OSContext'
import { useMilestones } from '@/lib/hooks/useMilestones'
import { getAppDateStr } from '@/lib/utils/appDate'
import { hapticSuccess } from '@/lib/utils/celebrate'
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

/**
 * Simple rule: task completion auto-progresses a goal up to 85% max.
 * Only pressing "Complete Goal" pushes it to 100%.
 */
function cappedGoalProgress(goal, tasks) {
  if (!goal) return 0
  if (goal.status === 'completed') return 100
  const linked = (tasks || []).filter((t) => t.goal_id === goal.id && t.status !== 'cancelled' && t.status !== 'failed')
  if (linked.length === 0) return 0
  const done = linked.filter((t) => t.status === 'completed').length
  return Math.min(85, Math.round((done / linked.length) * 85))
}

export default function GoalsPage() {
  const { user } = useOSSlice('auth')
  const { goals = [], loading, error, fetchGoals, addGoal, completeGoal } = useOSSlice('goals')
  const { tasks = [] } = useOSSlice('tasks')
  const milestones = useMilestones()
  const today = getAppDateStr()
  const thisMonth = currentMonthKey(today)
  const [creating, setCreating] = useState(0)
  const [showOther, setShowOther] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const onChange = () => setTick((n) => n + 1)
    window.addEventListener('lokios:focus-rules-changed', onChange)
    return () => window.removeEventListener('lokios:focus-rules-changed', onChange)
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const meta = useMemo(() => getTaskMeta(user?.id), [user?.id, tick])
  const extras = goals.length === 0 || 'why' in goals[0]

  const stats = useMemo(() => getMonthlyGoalStats(goals, thisMonth), [goals, thisMonth])
  const monthIds = useMemo(() => new Set(stats.inMonth.map((g) => g.id)), [stats.inMonth])
  const otherGoals = useMemo(() => goals.filter((g) => !monthIds.has(g.id)), [goals, monthIds])
  const atCap = !stats.canAddGoal

  const handleCompleteGoal = async (goal) => {
    if (!completeGoal || goal.status === 'completed') return
    hapticSuccess()
    await completeGoal(goal.id)
  }

  if (error) {
    return (
      <AppShell>
        <div className="page-container">
          <p className="text-zinc-400">{error}</p>
          <button type="button" className="opal-3d-btn mt-3" onClick={fetchGoals}>Try again</button>
        </div>
      </AppShell>
    )
  }

  if (loading && !goals.length) {
    return <AppShell><WinterLoader label="Loading" /></AppShell>
  }

  return (
    <AppShell>
      <div className="page-container" style={{ maxWidth: 780 }}>
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
          <div>
            <h1 className="page-title text-2xl sm:text-3xl">Goals</h1>
            <p className="page-subtitle mt-0.5">
              {monthLabel(thisMonth)} · Max {MAX_MONTHLY_GOALS}. Tasks fill to 85%; you confirm 100%.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-semibold text-zinc-400 tabular-nums">
              {stats.activeCount}/{MAX_MONTHLY_GOALS} active
            </span>
            <button type="button" disabled={atCap} onClick={() => setCreating((n) => n + 1)} className="opal-3d-btn min-h-[42px]">
              {atCap ? <Lock size={14} /> : <Plus size={15} />}
              {atCap ? 'Cap 3/3' : 'New goal'}
            </button>
          </div>
        </header>

        {stats.trophyEarned && (
          <div className="mb-5 opal-3d-card opal-3d-card-accent p-4 flex items-center gap-3.5">
            <div className="opal-gem" style={{ width: 46, height: 46 }}>
              <img src="/images/levels/tier-4.jpg" alt="Trophy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                {monthLabel(thisMonth)} Complete
              </div>
              <div className="font-semibold text-base text-white">3/3 Goals Conquered</div>
            </div>
          </div>
        )}

        {stats.inMonth.length === 0 ? (
          <div className="opal-3d-card p-10 text-center flex flex-col items-center gap-3">
            <Flag size={20} className="text-sky-400" />
            <p className="text-sm text-zinc-400 max-w-xs">
              No goals for {monthLabel(thisMonth)} yet. Pick up to 3 outcomes worth finishing.
            </p>
            <button type="button" className="opal-3d-btn" onClick={() => setCreating((n) => n + 1)}>
              <Plus size={15} /> Add goal 1 of 3
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {stats.inMonth.map((g) => {
              const done = g.status === 'completed'
              const pct = cappedGoalProgress(g, tasks)
              const linked = tasks.filter((t) => t.goal_id === g.id && t.status !== 'cancelled' && t.status !== 'failed')
              const linkedDone = linked.filter((t) => t.status === 'completed').length
              const gTopic = meta.goalTopics?.[g.id] || ''
              const readyToConfirm = !done && pct === 85

              return (
                <motion.div
                  key={g.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`opal-3d-card p-4 flex flex-col gap-3 ${done ? 'border-emerald-500/30 bg-[#08120e]' : readyToConfirm ? 'opal-3d-card-accent' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/goals/${g.id}`} className={`font-semibold text-base leading-snug ${done ? 'text-emerald-300' : 'text-white hover:text-sky-300'}`}>
                      {g.title}
                    </Link>
                    <span className={`text-xs font-semibold tabular-nums shrink-0 ${done ? 'text-emerald-400' : 'text-sky-300'}`}>
                      {pct}%
                    </span>
                  </div>

                  <div className="opal-xp-track">
                    <div
                      className={`opal-xp-fill ${done ? 'opal-xp-fill-emerald' : ''}`}
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
                      <Tag size={11} />
                      <select
                        value={gTopic}
                        onChange={(e) => setGoalTopic(user?.id, g.id, e.target.value)}
                        className="rounded-lg bg-black border border-white/[0.1] px-2 py-1 text-[11px] text-zinc-200 focus:outline-none focus:border-sky-400/50"
                      >
                        <option value="">Topic…</option>
                        {SUGGESTED_TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </label>

                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 tabular-nums">
                      <CheckSquare size={12} className="text-emerald-400" />
                      {linkedDone}/{linked.length} tasks
                    </span>
                  </div>

                  {!done && (
                    <button
                      type="button"
                      onClick={() => handleCompleteGoal(g)}
                      className={`w-full min-h-[38px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        readyToConfirm
                          ? 'bg-emerald-400 text-[#032116]'
                          : 'bg-white/[0.06] hover:bg-emerald-500/20 hover:text-emerald-300 text-zinc-300 border border-white/[0.08]'
                      }`}
                    >
                      <Check size={14} strokeWidth={2.5} />
                      {readyToConfirm ? 'All tasks done — Complete Goal (100%)' : 'Mark Goal Completed (100%)'}
                    </button>
                  )}
                </motion.div>
              )
            })}
          </div>
        )}

        {otherGoals.length > 0 && (
          <div className="mt-6 pt-4 border-t border-white/[0.07]">
            <button type="button" onClick={() => setShowOther((v) => !v)} className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 hover:text-zinc-200">
              {showOther ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              Other / past goals ({otherGoals.length})
            </button>
            {showOther && (
              <div className="ms-grid mt-3">
                {otherGoals.map((g) => (
                  <MissionCard key={g.id} goal={g} progress={cappedGoalProgress(g, tasks)} milestones={milestones.list} tasks={tasks} today={today} />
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
            const withMonthEnd = { ...payload, deadline: payload.deadline || endOfMonthStr(thisMonth) }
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
