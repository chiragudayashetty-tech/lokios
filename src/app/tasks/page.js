'use client'

import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Plus, Check, Lock, Trash2, LayoutGrid, List,
  ChevronDown, ChevronRight, Clock, Target, Tag
} from 'lucide-react'
import AppShell from '@/components/layout/AppShell'
import WinterLoader from '@/components/ui/WinterLoader'
import PriorityOverrideModal from '@/components/tasks/PriorityOverrideModal'
import { useOS, useOSSlice } from '@/lib/context/OSContext'
import { getAppDateStr } from '@/lib/utils/appDate'
import { onSettingsChange } from '@/lib/settings'
import { hapticSuccess, hapticTap, hapticWarning } from '@/lib/utils/celebrate'
import {
  MAX_DAILY_TASKS,
  SUGGESTED_TOPICS,
  currentMonthKey,
  getMonthlyGoalStats,
  getTaskMeta,
  saveTaskMeta,
  setTaskPriority,
  setTaskTopic,
  addSubtask,
  toggleSubtask,
  deleteSubtask,
  getOverduePriorityOne,
  getTodayTasks,
  overridePriorityOneWithPenalty,
  maybeAwardPriorityOneBonus,
  computeHabitProgression,
} from '@/lib/utils/focusRules'

const COLUMNS = [
  { id: 'pending', label: 'To Do' },
  { id: 'in_progress', label: 'Doing' },
  { id: 'completed', label: 'Done' },
]

function TaskCard({
  task, priority, topic, dueTime, activeGoals, subtasks,
  onComplete, onMoveStatus, onDelete, onSetPriority, onSetTopic, onSetDueTime,
  onLinkGoal, onAddSubtask, onToggleSubtask, onDeleteSubtask, draggable = false,
}) {
  const [open, setOpen] = useState(false)
  const [sub, setSub] = useState('')
  const done = task.status === 'completed'
  const subDone = subtasks.filter((s) => s.done).length
  const linkedGoal = activeGoals.find((g) => g.id === task.goal_id)

  return (
    <motion.div
      layout
      draggable={draggable}
      onDragStart={(e) => e.dataTransfer?.setData('text/plain', task.id)}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.2 }}
      className={`rounded-2xl border p-3.5 transition-colors ${
        done
          ? 'bg-[#08120e] border-emerald-500/20 opacity-80'
          : priority === 1
          ? 'bg-[#0c0d10] border-orange-400/40'
          : 'bg-[#0a0a0d] border-white/[0.08]'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          onClick={() => {
            if (done) { hapticTap(); onMoveStatus(task, 'pending') }
            else { hapticSuccess(); onComplete(task) }
          }}
          className={`opal-check mt-0.5 ${done ? 'is-done' : priority === 1 ? 'is-priority' : ''}`}
          aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
        >
          <Check size={13} strokeWidth={3} />
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            {[1, 2, 3].map((p) => (
              <button
                key={p}
                type="button"
                disabled={done}
                onClick={() => onSetPriority(task.id, priority === p ? null : p)}
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                  priority === p
                    ? p === 1
                      ? 'bg-orange-500/20 border-orange-400/50 text-orange-300'
                      : 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                    : 'border-white/[0.07] text-zinc-500'
                }`}
              >
                #{p}
              </button>
            ))}
            {dueTime && (
              <span className="inline-flex items-center gap-1 text-[10px] text-sky-300 tabular-nums">
                <Clock size={10} /> {dueTime}
              </span>
            )}
            {topic && (
              <span className="inline-flex items-center gap-1 text-[10px] text-zinc-400">
                <Tag size={9} /> {topic}
              </span>
            )}
          </div>

          <div className={`text-sm font-medium leading-snug ${done ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>
            {task.title}
          </div>

          {linkedGoal && (
            <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-sky-300/85 truncate max-w-full">
              <Target size={10} /> {linkedGoal.title}
            </div>
          )}

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="mt-2 flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-200"
          >
            {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            Details {subtasks.length > 0 ? `(${subDone}/${subtasks.length})` : ''}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onDelete(task)}
          className="text-zinc-600 hover:text-rose-400 p-1 shrink-0"
          aria-label={`Delete ${task.title}`}
        >
          <Trash2 size={14} />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-3 pt-3 pl-8 border-t border-white/[0.06] space-y-2.5">
              {/* Single timing field + Topic + Goal link */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="time"
                  value={dueTime || ''}
                  onChange={(e) => onSetDueTime(task.id, e.target.value)}
                  aria-label="Task due time"
                  className="rounded-lg bg-black border border-white/[0.1] px-2 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400/50"
                />
                <select
                  value={topic || ''}
                  onChange={(e) => onSetTopic(task.id, e.target.value)}
                  className="rounded-lg bg-black border border-white/[0.1] px-2 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400/50"
                >
                  <option value="">Topic…</option>
                  {SUGGESTED_TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <select
                  value={task.goal_id || ''}
                  onChange={(e) => onLinkGoal(task.id, e.target.value || null)}
                  className="rounded-lg bg-black border border-white/[0.1] px-2 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400/50"
                >
                  <option value="">Goal…</option>
                  {activeGoals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
                </select>
              </div>

              {/* Subtasks */}
              <div className="space-y-1.5">
                {subtasks.map((s) => (
                  <div key={s.id} className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => onToggleSubtask(task.id, s.id)}
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                        s.done ? 'bg-emerald-400 border-emerald-400 text-[#032116]' : 'border-white/25 text-transparent'
                      }`}
                    >
                      <Check size={10} strokeWidth={3} />
                    </button>
                    <span className={`flex-1 ${s.done ? 'line-through text-zinc-500' : 'text-zinc-200'}`}>{s.title}</span>
                    <button type="button" onClick={() => onDeleteSubtask(task.id, s.id)} className="text-zinc-600 hover:text-rose-400">
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!sub.trim()) return
                    onAddSubtask(task.id, sub.trim())
                    setSub('')
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={sub}
                    onChange={(e) => setSub(e.target.value)}
                    placeholder="Add subtask…"
                    className="flex-1 bg-black border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-sky-400/50"
                  />
                  <button type="submit" disabled={!sub.trim()} className="px-2.5 rounded-lg bg-white/[0.08] text-xs font-semibold text-white disabled:opacity-35">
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
  const { habits = [], monthLogs = [] } = useOSSlice('habits')
  const { tasks = [], loading, addTask, patchTask } = useOSSlice('tasks')
  const { goals = [] } = useOSSlice('goals')
  const { completeOperation, deleteOperation, syncMissionProgress } = useOS()
  const [now, setNow] = useState(() => new Date())
  const today = getAppDateStr(now)
  const thisMonth = currentMonthKey(today)

  const [view, setView] = useState('board') // 'board' | 'list'
  const [title, setTitle] = useState('')
  const [adding, setAdding] = useState(false)
  const [busyIds, setBusyIds] = useState(() => new Set())
  const [overrideOpen, setOverrideOpen] = useState(false)
  const [dragCol, setDragCol] = useState(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000)
    const off = onSettingsChange(() => setNow(new Date()))
    const onRules = () => setTick((n) => n + 1)
    window.addEventListener('lokios:focus-rules-changed', onRules)
    return () => { clearInterval(t); off(); window.removeEventListener('lokios:focus-rules-changed', onRules) }
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const meta = useMemo(() => getTaskMeta(user?.id), [user?.id, tick])
  const habitProg = useMemo(() => computeHabitProgression(user?.id, habits, monthLogs, today), [user?.id, habits, monthLogs, today, tick])
  const overdueP1 = useMemo(() => getOverduePriorityOne(tasks, meta, today), [tasks, meta, today])

  const activeGoals = useMemo(
    () => getMonthlyGoalStats(goals, thisMonth).inMonth.filter((g) => !['completed', 'failed', 'cancelled'].includes(g.status)),
    [goals, thisMonth]
  )

  const todayTasks = useMemo(() => {
    const list = getTodayTasks(tasks, today)
    return [...list].sort((a, b) => (meta.priorities?.[a.id] || 99) - (meta.priorities?.[b.id] || 99))
  }, [tasks, meta, today])

  const atCap = todayTasks.length >= MAX_DAILY_TASKS
  const addDisabled = atCap || !!overdueP1

  const setDueTime = (taskId, time) => {
    const cur = getTaskMeta(user?.id)
    const dueTimes = { ...(cur.dueTimes || {}) }
    if (!time) delete dueTimes[taskId]
    else dueTimes[taskId] = time
    saveTaskMeta(user?.id, { ...cur, dueTimes })
  }

  const handleAdd = async (e) => {
    e.preventDefault()
    const clean = title.trim()
    if (!clean || addDisabled || adding) return
    setAdding(true)
    try {
      const used = new Set(todayTasks.map((t) => meta.priorities?.[t.id]).filter(Boolean))
      const nextRank = [1, 2, 3].find((r) => !used.has(r)) || null
      const res = await addTask({ title: clean, due_date: today, status: 'pending', difficulty: nextRank === 1 ? 'HARD' : 'MEDIUM' })
      const createdId = res?.id || res?.data?.id
      if (createdId && !res?.error) {
        if (nextRank) setTaskPriority(user?.id, createdId, nextRank, todayTasks.map((t) => t.id))
        hapticTap()
        setTitle('')
      }
    } finally { setAdding(false) }
  }

  const handleComplete = async (task) => {
    if (!task?.id || busyIds.has(task.id)) return
    setBusyIds((p) => new Set(p).add(task.id))
    try {
      hapticSuccess()
      const updated = await completeOperation(task.id)
      if (updated) await maybeAwardPriorityOneBonus(user?.id, task, tasks, today)
    } finally {
      setBusyIds((p) => { const n = new Set(p); n.delete(task.id); return n })
    }
  }

  const handleMoveStatus = async (task, nextStatus) => {
    if (!task?.id || task.status === nextStatus) return
    if (nextStatus === 'completed') return handleComplete(task)
    await patchTask?.(task.id, { status: nextStatus, completed_at: null })
  }

  const handleLinkGoal = async (taskId, goalId) => {
    const prev = tasks.find((t) => t.id === taskId)
    const oldGoalId = prev?.goal_id || null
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

  const handleUseShield = async () => {
    const used = habitProg.consumeShield(today)
    if (!used) return
    const cur = getTaskMeta(user?.id)
    saveTaskMeta(user?.id, {
      ...cur,
      overrides: { ...cur.overrides, [today]: { taskId: overdueP1?.id, reason: 'Freeze Shield used', penalty: 0, at: new Date().toISOString() } },
    })
    hapticTap()
    setOverrideOpen(false)
  }

  if (loading && !tasks.length) return <AppShell><WinterLoader label="Loading" /></AppShell>

  const colOf = (t) => (t.status === 'completed' ? 'completed' : t.status === 'in_progress' ? 'in_progress' : 'pending')

  const renderCard = (t, draggable = false) => (
    <TaskCard
      key={t.id}
      task={t}
      draggable={draggable}
      priority={meta.priorities?.[t.id] || null}
      topic={meta.topics?.[t.id] || null}
      dueTime={meta.dueTimes?.[t.id] || ''}
      activeGoals={activeGoals}
      subtasks={meta.subtasks?.[t.id] || []}
      onComplete={handleComplete}
      onMoveStatus={handleMoveStatus}
      onDelete={(item) => deleteOperation(item.id)}
      onSetPriority={(id, rank) => setTaskPriority(user?.id, id, rank, todayTasks.map((x) => x.id))}
      onSetTopic={(id, tp) => setTaskTopic(user?.id, id, tp)}
      onSetDueTime={setDueTime}
      onLinkGoal={handleLinkGoal}
      onAddSubtask={(id, s) => addSubtask(user?.id, id, s)}
      onToggleSubtask={(id, sid) => toggleSubtask(user?.id, id, sid)}
      onDeleteSubtask={(id, sid) => deleteSubtask(user?.id, id, sid)}
    />
  )

  return (
    <AppShell>
      <div className="page-container" style={{ maxWidth: 920 }}>
        <header className="flex items-end justify-between gap-3 mb-5">
          <div>
            <h1 className="page-title text-2xl sm:text-3xl">Tasks</h1>
            <p className="page-subtitle">{todayTasks.length}/{MAX_DAILY_TASKS} today · #1 first gives 2× XP</p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0a0a0d] border border-white/[0.08]">
            <button type="button" onClick={() => setView('board')} className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${view === 'board' ? 'bg-sky-400/15 text-sky-300' : 'text-zinc-500'}`}>
              <LayoutGrid size={13} /> Board
            </button>
            <button type="button" onClick={() => setView('list')} className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${view === 'list' ? 'bg-sky-400/15 text-sky-300' : 'text-zinc-500'}`}>
              <List size={13} /> List
            </button>
          </div>
        </header>

        {overdueP1 && (
          <div className="mb-4 rounded-2xl border border-orange-500/35 bg-orange-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Lock size={16} className="text-orange-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-orange-300">Locked · Unfinished #1</div>
                <div className="text-sm font-medium text-white">{overdueP1.title}</div>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button type="button" onClick={() => handleComplete(overdueP1)} className="opal-3d-btn min-h-[38px] text-xs px-3">Mark done</button>
              <button type="button" onClick={() => setOverrideOpen(true)} className="px-3 py-2 rounded-xl text-xs font-semibold border border-orange-400/40 text-orange-200">
                Defer
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleAdd} className="flex gap-2 mb-5">
          <input
            type="text"
            disabled={addDisabled}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={overdueP1 ? 'Complete or defer #1 first' : atCap ? 'Locked at 3/3 today' : 'Add task…'}
            className="flex-1 min-h-[46px] bg-[#0a0a0d] border border-white/[0.09] rounded-2xl px-4 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-sky-400/60 disabled:opacity-45 disabled:cursor-not-allowed"
          />
          <button type="submit" disabled={addDisabled || !title.trim() || adding} className="opal-3d-btn min-h-[46px] shrink-0">
            {addDisabled ? <Lock size={14} /> : <Plus size={16} />}
            Add
          </button>
        </form>

        {view === 'board' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {COLUMNS.map((col) => {
              const items = todayTasks.filter((t) => colOf(t) === col.id)
              return (
                <div
                  key={col.id}
                  onDragOver={(e) => { e.preventDefault(); setDragCol(col.id) }}
                  onDragLeave={() => setDragCol(null)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDragCol(null)
                    const taskId = e.dataTransfer.getData('text/plain')
                    const task = todayTasks.find((t) => t.id === taskId)
                    if (task) handleMoveStatus(task, col.id)
                  }}
                  className={`rounded-2xl border p-3 min-h-[160px] transition-colors ${
                    dragCol === col.id ? 'bg-sky-500/[0.07] border-sky-400/45' : 'bg-[#050507] border-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3 px-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">{col.label}</span>
                    <span className="text-[11px] text-zinc-600 tabular-nums">{items.length}</span>
                  </div>
                  <div className="space-y-2.5">
                    <AnimatePresence initial={false}>
                      {items.map((t) => renderCard(t, true))}
                    </AnimatePresence>
                    {items.length === 0 && (
                      <div className="text-[11px] text-zinc-700 text-center py-8">Drop task here</div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="space-y-2.5">
            {todayTasks.length === 0 ? (
              <div className="opal-3d-card p-8 text-center text-sm text-zinc-500">No tasks for today yet.</div>
            ) : (
              todayTasks.map((t) => renderCard(t, false))
            )}
          </div>
        )}

        <PriorityOverrideModal
          open={overrideOpen}
          task={overdueP1}
          shieldsAvailable={habitProg.shieldsAvailable}
          onClose={() => setOverrideOpen(false)}
          onConfirm={handleOverride}
          onUseShield={handleUseShield}
        />
      </div>
    </AppShell>
  )
}
