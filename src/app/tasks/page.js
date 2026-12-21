'use client'

import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  CheckSquare, Plus, Check, Lock, Sparkles, Trash2,
  ChevronDown, ChevronRight, StickyNote, AlertTriangle, ListTodo, Target, Tag
} from 'lucide-react'
import AppShell from '@/components/layout/AppShell'
import WinterLoader from '@/components/ui/WinterLoader'
import TopicNotes from '@/components/tasks/TopicNotes'
import PriorityOverrideModal from '@/components/tasks/PriorityOverrideModal'
import { useOS, useOSSlice } from '@/lib/context/OSContext'
import { getAppDateStr } from '@/lib/utils/appDate'
import { onSettingsChange } from '@/lib/settings'
import { celebrateAt, hapticSuccess, hapticWarning } from '@/lib/utils/celebrate'
import {
  MAX_DAILY_TASKS,
  SUGGESTED_TOPICS,
  currentMonthKey,
  getMonthlyGoalStats,
  getTaskMeta,
  setTaskPriority,
  setTaskTopic,
  addSubtask,
  toggleSubtask,
  deleteSubtask,
  getOverduePriorityOne,
  getTodayTasks,
  overridePriorityOneWithPenalty,
  maybeAwardPriorityOneBonus,
  getTopicNotes,
} from '@/lib/utils/focusRules'

function TaskRuleCard({
  task,
  priority,
  topic,
  activeGoals,
  subtasks,
  onComplete,
  onDelete,
  onSetPriority,
  onSetTopic,
  onLinkGoal,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
}) {
  const [expanded, setExpanded] = useState(false)
  const [subTitle, setSubTitle] = useState('')
  const done = task.status === 'completed'
  const subDone = subtasks.filter((s) => s.done).length
  const linkedGoal = activeGoals.find((g) => g.id === task.goal_id)

  const submitSub = (e) => {
    e.preventDefault()
    if (!subTitle.trim()) return
    onAddSubtask(task.id, subTitle.trim())
    setSubTitle('')
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
      className={`opal-3d-card p-4 ${
        done
          ? 'opacity-70'
          : priority === 1
          ? 'opal-3d-card-accent'
          : ''
      }`}
    >
      <div className="flex items-start gap-3">
        <button
          type="button"
          disabled={done}
          onClick={(e) => {
            celebrateAt(e.clientX, e.clientY)
            onComplete(task)
          }}
          aria-label={done ? `${task.title} completed` : `Complete ${task.title}`}
          className={`opal-check mt-0.5 ${done ? 'is-done' : priority === 1 ? 'is-priority' : ''}`}
        >
          <Check size={15} strokeWidth={3.2} />
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
            {[1, 2, 3].map((p) => (
              <button
                key={p}
                type="button"
                disabled={done}
                onClick={() => onSetPriority(task.id, priority === p ? null : p)}
                className={`opal-tap min-w-[32px] h-6 px-2 rounded-full text-[11px] font-bold border transition-colors ${
                  priority === p
                    ? p === 1
                      ? 'bg-amber/25 border-amber/55 text-amber'
                      : 'bg-white/15 border-white/30 text-white'
                    : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                }`}
              >
                #{p}
              </button>
            ))}
            {priority === 1 && !done && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber/15 text-amber">
                <Sparkles size={10} /> 2× XP
              </span>
            )}
            {topic && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/30 text-violet-200">
                <Tag size={9} /> {topic}
              </span>
            )}
            {linkedGoal && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 truncate max-w-[160px]">
                <Target size={9} /> {linkedGoal.title}
              </span>
            )}
          </div>

          <h3 className={`font-display font-semibold text-[15px] leading-snug ${done ? 'line-through text-slate-400' : 'text-white'}`}>
            {task.title}
          </h3>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="opal-tap mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-300/80 hover:text-white"
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            Subtasks & links {subtasks.length > 0 ? `(${subDone}/${subtasks.length})` : ''}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onDelete(task)}
          className="opal-tap text-slate-500 hover:text-rose-400 p-2 -mr-1.5 -mt-1 shrink-0"
          aria-label={`Delete ${task.title}`}
        >
          <Trash2 size={16} />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-3 pt-3 pl-9 border-t border-white/[0.07] flex flex-col gap-3">
              {/* Connect Topic + Monthly Goal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Topic
                  <select
                    value={topic || ''}
                    onChange={(e) => onSetTopic(task.id, e.target.value)}
                    className="rounded-xl bg-white/[0.05] border border-white/[0.1] px-2.5 py-2 text-xs text-white focus:outline-none focus:border-violet-400/50"
                  >
                    <option value="">No topic</option>
                    {SUGGESTED_TOPICS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Link to monthly goal
                  <select
                    value={task.goal_id || ''}
                    onChange={(e) => onLinkGoal(task.id, e.target.value || null)}
                    className="rounded-xl bg-white/[0.05] border border-white/[0.1] px-2.5 py-2 text-xs text-white focus:outline-none focus:border-violet-400/50"
                  >
                    <option value="">None</option>
                    {activeGoals.map((g) => (
                      <option key={g.id} value={g.id}>{g.title}</option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Subtasks */}
              <div className="flex flex-col gap-2">
                {subtasks.map((s) => (
                  <div key={s.id} className="flex items-center gap-2.5 text-sm">
                    <button
                      type="button"
                      onClick={() => onToggleSubtask(task.id, s.id)}
                      className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 transition-all ${
                        s.done
                          ? 'bg-emerald-500 border-emerald-400 text-[#052316]'
                          : 'border-white/25 bg-white/[0.03] text-transparent'
                      }`}
                      aria-label={`Toggle ${s.title}`}
                    >
                      <Check size={12} strokeWidth={3} />
                    </button>
                    <span className={`flex-1 text-xs ${s.done ? 'line-through text-slate-500' : 'text-slate-200'}`}>
                      {s.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteSubtask(task.id, s.id)}
                      className="text-slate-500 hover:text-rose-400 p-1"
                      aria-label={`Delete ${s.title}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                <form onSubmit={submitSub} className="flex items-center gap-2 mt-1">
                  <input
                    type="text"
                    value={subTitle}
                    onChange={(e) => setSubTitle(e.target.value)}
                    placeholder="Add subtask…"
                    className="flex-1 bg-white/[0.05] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400/50"
                  />
                  <button
                    type="submit"
                    disabled={!subTitle.trim()}
                    className="px-3.5 py-2 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-xs font-semibold text-white disabled:opacity-40"
                  >
                    Add
                  </button>
                </form>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export default function TasksPage() {
  const { user } = useOSSlice('auth')
  const { tasks = [], loading, addTask, patchTask } = useOSSlice('tasks')
  const { goals = [] } = useOSSlice('goals')
  const { completeOperation, deleteOperation, syncMissionProgress } = useOS()
  const [now, setNow] = useState(() => new Date())
  const today = getAppDateStr(now)
  const thisMonth = currentMonthKey(today)

  const [tab, setTab] = useState('tasks')
  const [title, setTitle] = useState('')
  const [adding, setAdding] = useState(false)
  const [busyIds, setBusyIds] = useState(() => new Set())
  const [showBacklog, setShowBacklog] = useState(false)
  const [overrideOpen, setOverrideOpen] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000)
    const off = onSettingsChange(() => setNow(new Date()))
    const onChange = () => setTick((n) => n + 1)
    window.addEventListener('lokios:focus-rules-changed', onChange)
    return () => {
      clearInterval(t)
      off()
      window.removeEventListener('lokios:focus-rules-changed', onChange)
    }
  }, [])

  const meta = useMemo(() => getTaskMeta(user?.id), [user?.id, tick])
  const notes = useMemo(() => getTopicNotes(user?.id), [user?.id, tick])
  const overdueP1 = useMemo(() => getOverduePriorityOne(tasks, meta, today), [tasks, meta, today])

  const activeMonthGoals = useMemo(() => {
    const stats = getMonthlyGoalStats(goals, thisMonth)
    return stats.inMonth.filter((g) => !['completed', 'failed', 'cancelled'].includes(g.status))
  }, [goals, thisMonth])

  const todayTasks = useMemo(() => {
    const list = getTodayTasks(tasks, today)
    return [...list].sort((a, b) => {
      const pa = meta.priorities?.[a.id] || 99
      const pb = meta.priorities?.[b.id] || 99
      const da = a.status === 'completed' ? 1 : 0
      const db = b.status === 'completed' ? 1 : 0
      return da - db || pa - pb
    })
  }, [tasks, meta, today])

  const existingOpenOthers = useMemo(() => {
    const ids = new Set(todayTasks.map((t) => t.id))
    return tasks.filter(
      (t) => !ids.has(t.id) && !['completed', 'failed', 'cancelled'].includes(t.status) && t.id !== overdueP1?.id
    )
  }, [tasks, todayTasks, overdueP1])

  const atCap = todayTasks.length >= MAX_DAILY_TASKS
  const addDisabled = atCap || !!overdueP1

  const handleAdd = async (e) => {
    e.preventDefault()
    const clean = title.trim()
    if (!clean || addDisabled || adding) return
    setAdding(true)
    try {
      const usedRanks = new Set(todayTasks.map((t) => meta.priorities?.[t.id]).filter(Boolean))
      const nextRank = [1, 2, 3].find((r) => !usedRanks.has(r)) || null
      const res = await addTask({
        title: clean,
        due_date: today,
        status: 'pending',
        difficulty: nextRank === 1 ? 'HARD' : 'MEDIUM',
      })
      const createdId = res?.id || res?.data?.id
      if (createdId && !res?.error) {
        if (nextRank) setTaskPriority(user?.id, createdId, nextRank, todayTasks.map((t) => t.id))
        setTitle('')
      }
    } finally {
      setAdding(false)
    }
  }

  const handleComplete = async (task) => {
    if (!task?.id || busyIds.has(task.id)) return
    setBusyIds((prev) => new Set(prev).add(task.id))
    try {
      hapticSuccess()
      const updated = await completeOperation(task.id)
      if (updated) {
        await maybeAwardPriorityOneBonus(user?.id, task, tasks, today)
      }
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev)
        next.delete(task.id)
        return next
      })
    }
  }

  const handleLinkGoal = async (taskId, goalId) => {
    const prevTask = tasks.find((t) => t.id === taskId)
    const oldGoalId = prevTask?.goal_id || null
    const res = patchTask ? await patchTask(taskId, { goal_id: goalId }) : null
    if (res?.error) return
    const after = tasks.map((t) => (t.id === taskId ? { ...t, goal_id: goalId } : t))
    if (oldGoalId && oldGoalId !== goalId) await syncMissionProgress?.(oldGoalId, after)
    if (goalId && goalId !== oldGoalId) await syncMissionProgress?.(goalId, after)
  }

  const handleOverride = async (reason) => {
    hapticWarning()
    await overridePriorityOneWithPenalty(user?.id, overdueP1, reason, today)
    setOverrideOpen(false)
  }

  if (loading && !tasks.length) {
    return <AppShell><WinterLoader label="Loading tasks" /></AppShell>
  }

  return (
    <AppShell>
      <div className="page-container" style={{ maxWidth: 740 }}>
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
          <div>
            <h1 className="page-title flex items-center gap-2.5">
              <CheckSquare className="text-amber" size={24} /> Tasks
            </h1>
            <p className="page-subtitle">
              Top 3 today · Finish <b>#1</b> first for 2× XP · Link to goals &amp; topics.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-1 p-1 rounded-2xl bg-white/[0.05] border border-white/[0.1]">
            <button
              type="button"
              onClick={() => setTab('tasks')}
              className={`opal-tap flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors ${
                tab === 'tasks' ? 'bg-white/15 text-white shadow-sm' : 'text-slate-400'
              }`}
            >
              <ListTodo size={14} /> Today ({todayTasks.length}/{MAX_DAILY_TASKS})
            </button>
            <button
              type="button"
              onClick={() => setTab('notes')}
              className={`opal-tap flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors ${
                tab === 'notes' ? 'bg-white/15 text-white shadow-sm' : 'text-slate-400'
              }`}
            >
              <StickyNote size={14} /> Notes ({notes.length})
            </button>
          </div>
        </header>

        {tab === 'notes' ? (
          <TopicNotes
            userId={user?.id}
            notes={notes}
            tasks={tasks}
            goals={goals}
            taskTopics={meta.topics}
            goalTopics={meta.goalTopics}
          />
        ) : (
          <div className="flex flex-col gap-3.5">
            {overdueP1 && (
              <div className="opal-3d-card p-4 border-rose-500/40 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Lock size={18} className="text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                      Locked · Yesterday&apos;s #1 is unfinished
                    </div>
                    <div className="text-sm font-semibold text-white mt-0.5">{overdueP1.title}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button type="button" onClick={() => handleComplete(overdueP1)} className="opal-3d-btn text-xs min-h-[38px] px-3.5">
                    Mark done
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverrideOpen(true)}
                    className="opal-tap min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border border-rose-400/40 text-rose-200 bg-rose-500/15"
                  >
                    Defer (-50 XP)
                  </button>
                </div>
              </div>
            )}

            {/* Quick Add */}
            <form onSubmit={handleAdd} className="flex items-center gap-2">
              <input
                type="text"
                disabled={addDisabled}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  overdueP1
                    ? 'Complete or defer #1 first'
                    : atCap
                    ? 'Cap reached (3/3 today)'
                    : 'Add one of today’s 3 tasks…'
                }
                className="flex-1 min-h-[48px] bg-white/[0.05] border border-white/[0.11] rounded-2xl px-4 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400/60 disabled:opacity-45 disabled:cursor-not-allowed"
              />
              <button type="submit" disabled={addDisabled || !title.trim() || adding} className="opal-3d-btn shrink-0 min-h-[48px]">
                {addDisabled ? <Lock size={15} /> : <Plus size={16} />}
                Add
              </button>
            </form>

            {atCap && !overdueP1 && (
              <div className="flex items-center gap-1.5 text-xs text-slate-400 px-1">
                <AlertTriangle size={12} className="text-amber" />
                3/3 daily slots filled — finish these before adding more.
              </div>
            )}

            {/* Today's 3 */}
            {todayTasks.length === 0 ? (
              <div className="opal-3d-card p-8 text-center text-slate-400 text-sm">
                No tasks locked in for today. Pick up to 3 that actually move the needle.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <AnimatePresence initial={false}>
                  {todayTasks.map((t) => (
                    <TaskRuleCard
                      key={t.id}
                      task={t}
                      priority={meta.priorities?.[t.id] || null}
                      topic={meta.topics?.[t.id] || null}
                      activeGoals={activeMonthGoals}
                      subtasks={meta.subtasks?.[t.id] || []}
                      onComplete={handleComplete}
                      onDelete={(item) => deleteOperation(item.id)}
                      onSetPriority={(id, rank) => setTaskPriority(user?.id, id, rank, todayTasks.map((x) => x.id))}
                      onSetTopic={(id, tp) => setTaskTopic(user?.id, id, tp)}
                      onLinkGoal={handleLinkGoal}
                      onAddSubtask={(id, sub) => addSubtask(user?.id, id, sub)}
                      onToggleSubtask={(id, subId) => toggleSubtask(user?.id, id, subId)}
                      onDeleteSubtask={(id, subId) => deleteSubtask(user?.id, id, subId)}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}

            {existingOpenOthers.length > 0 && (
              <div className="mt-3 pt-4 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setShowBacklog((v) => !v)}
                  className="opal-tap flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-white"
                >
                  {showBacklog ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  Existing tasks ({existingOpenOthers.length})
                </button>
                {showBacklog && (
                  <div className="mt-3 flex flex-col gap-2">
                    {existingOpenOthers.map((t) => (
                      <div key={t.id} className="opal-3d-card px-3.5 py-3 flex items-center justify-between gap-3">
                        <span className="text-sm text-slate-200 truncate">{t.title}</span>
                        <div className="flex items-center gap-3 shrink-0">
                          <button type="button" onClick={() => handleComplete(t)} className="text-xs font-bold text-emerald-400">
                            Done
                          </button>
                          <button type="button" onClick={() => deleteOperation(t.id)} className="text-slate-500 hover:text-rose-400" aria-label={`Delete ${t.title}`}>
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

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
