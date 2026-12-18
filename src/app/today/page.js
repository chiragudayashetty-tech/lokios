'use client'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useSettings } from '@/lib/hooks/useSettings'
import { saveSettings } from '@/lib/settings'
import { Check, ChevronRight } from 'lucide-react'
import { useOS, useOSSlice } from '@/lib/context/OSContext'
import { getLocalDateStr } from '@/lib/utils/dates'

import DailyCheckIn from '@/components/v2/DailyCheckIn'
import { rankTasks, planCapacity, preferences, recurringBatches, scheduleAroundCalendar } from '@/lib/intelligence/engine.mjs'
import { calculateLevel } from '@/lib/utils/xp'

export default function TodayPage() {
  const { user } = useOSSlice('auth')
  const { events = [], loading: calendarLoading, loadError: calendarError } = useOSSlice('calendar')
  const { goals = [] } = useOSSlice('goals')
  const { profile } = useOSSlice('profile')
  const [scheduleNow, setScheduleNow] = useState(() => Date.now())
  const [finishing, setFinishing] = useState(null)
  const [completionError, setCompletionError] = useState('')
  const settings = useSettings()
  const { tasks = [], loading, error } = useOSSlice('tasks')
  const { habits = [], todayLogs = [], toggleHabit } = useOSSlice('habits')
  const { completeOperation } = useOS()
  const today = getLocalDateStr()
  const available = useMemo(() => tasks.filter(t => !['completed','cancelled','failed'].includes(t.status)).sort((a,b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999'))), [tasks])
  const chosen = settings.todayChoices || { tasks: [], habits: [] }
  const selectedTasks = available.filter(t => (chosen.tasks || []).includes(t.id))
  const intelligence = { ...preferences, ...settings.intelligence }
  const ranked = rankTasks(tasks, goals, today, intelligence)
  const capacity = intelligence.capacityMinutes > 0 ? planCapacity(ranked, intelligence.capacityMinutes, intelligence.bufferPercent) : null
  const windowStart = intelligence.workStart && new Date(`${today}T${intelligence.workStart}`)
  const windowEnd = intelligence.workEnd && new Date(`${today}T${intelligence.workEnd}`)
  const schedule = windowStart && windowEnd && !calendarLoading && !calendarError && windowStart < windowEnd
    ? scheduleAroundCalendar(ranked, events, Math.max(scheduleNow, windowStart.getTime()), windowEnd, intelligence.bufferPercent)
    : null
  const batches = recurringBatches(ranked)
  const blocker = ranked.find(({task}) => task.postponement_count >= 3 && !intelligence.dismissedBlockers?.[task.id])?.task
  const suggested = intelligence.automatic ? ranked.map(item => item.task) : available
  const priorities = (selectedTasks.length ? selectedTasks : suggested).slice(0,3)
  const scheduled = habits.filter(h => !h.frequency_days || h.frequency_days.includes(new Date().getDay()))
  const selectedHabits = scheduled.filter(h => (chosen.habits || []).includes(h.id))
  const essentials = selectedHabits.length ? selectedHabits.slice(0,3) : scheduled.slice(0,3)
  const choose = (kind, id) => {
    const current = chosen[kind] || []
    const next = current.includes(id) ? current.filter(x => x !== id) : [...current, id].slice(-3)
    saveSettings({ todayChoices: { ...chosen, [kind]: next } }, user?.id)
  }
  const doneToday = tasks.filter(task => task.status === 'completed' && task.completed_at && getLocalDateStr(new Date(task.completed_at)) === today).length
  const dueToday = available.filter(task => task.due_date?.slice(0, 10) === today).length
  async function finish(id) {
    if (finishing) return
    setFinishing(id)
    setCompletionError('')
    try {
      const task = await completeOperation(id)
      if (!task) setCompletionError('Task could not be completed. Try again.')
    } catch {
      setCompletionError('Task could not be completed. Try again.')
    } finally {
      setFinishing(null)
    }
  }
  return <div className="v2-page v2-today">
    <header className="v2-hero"><div><span className="v2-eyebrow">{new Date().toLocaleDateString(undefined, { weekday:'long', month:'long', day:'numeric' })}</span><h1>Make room for<br/>what matters.</h1>{profile && <p>Level {calculateLevel(profile.total_xp || 0)}</p>}</div></header>
    <section className="v2-section"><div className="v2-row"><div><span className="v2-eyebrow">YOUR FOCUS</span><h2>Today’s priorities</h2></div><Link href="/tasks">All tasks <ChevronRight size={16}/></Link></div>
      {!loading && !error && <div className="v2-daily-progress"><progress aria-label="Today’s task progress" max={Math.max(1, doneToday + dueToday)} value={doneToday}/><small>{doneToday} done today · {dueToday} due today</small></div>}
      {completionError && <p role="alert">{completionError}</p>}
      {loading ? <p>Loading your tasks…</p> : error ? <p role="alert">{error}</p> : priorities.length ? <div className="v2-list">{priorities.map(t => <div className="v2-item" key={t.id}><button className={`v2-check ${finishing === t.id ? 'is-finishing' : ''}`} disabled={!!finishing} type="button" aria-label={`Complete ${t.title}`} onClick={() => finish(t.id)}><Check size={17}/></button><span>{t.title}</span>{t.due_date && <small>{t.due_date.slice(0,10) < today ? 'Due earlier' : t.due_date.slice(0,10) === today ? 'Today' : t.due_date.slice(0,10)}</small>}</div>)}</div> : <div className="v2-empty">No priorities yet. Add a task when you’re ready.</div>}
    </section>
    {intelligence.automatic && priorities.length > 0 && <details className="v2-chooser" onToggle={event => { if (event.currentTarget.open) setScheduleNow(Date.now()) }}>
      <summary>Why these tasks?</summary>
      <ul>{ranked.filter(item => priorities.some(task => task.id === item.task.id)).map(({ task, reasons, effort }) =>
        <li key={task.id}><strong>{task.title}</strong> · {reasons.join(' · ') || 'Open task'}{effort.minutes && ` · ${effort.minutes} min (${effort.confidence})`}{effort.count > 0 && ` · ${effort.count} recorded comparisons`}</li>
      )}</ul>
      {batches.length > 0 && <ul aria-label="Recurring tasks that could be batched">{batches.map(([category, group]) => <li key={category}>Batch {group.map(({ task }) => task.title).join(', ')}</li>)}</ul>}
      {blocker && <p>{blocker.title} has been postponed {blocker.postponement_count} times. Consider a smaller next step or a dedicated block. <button type="button" className="v2-link-button" onClick={() => saveSettings({ intelligence: { ...settings.intelligence, dismissedBlockers: { ...intelligence.dismissedBlockers, [blocker.id]: true } } }, user?.id)}>Dismiss</button></p>}
      {calendarError && windowStart && windowEnd && <p>Calendar unavailable. Time blocks are paused until commitments can be loaded.</p>}
      {schedule && <><p>{schedule.capacity} available minutes after calendar commitments and buffer.</p>
        <ol>{schedule.blocks.slice(0, 3).map(({ item, start, end }) => <li key={item.task.id}>
          {new Date(start).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'})}–{new Date(end).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'})} · {item.task.title}
        </li>)}</ol>
        {schedule.overflow.length > 0 && <p>{schedule.overflow.length} estimated tasks need another window.</p>}
      </>}
      {!schedule && capacity && <p>{capacity.used} of {capacity.capacity} available minutes fit after buffer. {capacity.overflow.length} estimated tasks do not fit. {capacity.unknown.length} have unknown effort.</p>}
    </details>}
    <details className="v2-chooser"><summary>Choose priorities</summary><p>Select up to three tasks.</p>{available.map(t => <label key={t.id}><input type="checkbox" checked={(chosen.tasks || []).includes(t.id)} onChange={() => choose('tasks',t.id)} /> {t.title}</label>)}</details>
    <section className="v2-section"><div className="v2-row"><div><span className="v2-eyebrow">OPTIONAL</span><h2>Daily essentials</h2></div><Link href="/quests">Manage <ChevronRight size={16}/></Link></div><div className="v2-list">{essentials.map(h => { const done = todayLogs.some(l => l.habit_id === h.id && (l.status === 'completed' || !l.status)); return <div className="v2-item" key={h.id}><button className={`v2-check ${done ? 'done' : ''}`} type="button" aria-label={`${done ? 'Undo' : 'Complete'} ${h.title}`} onClick={() => toggleHabit(h.id)}><Check size={17}/></button><span>{h.title}</span></div> })}{!essentials.length && <p>Nothing to check in on today.</p>}</div></section>
    <details className="v2-chooser"><summary>Choose essentials</summary><p>Select up to three habits.</p>{scheduled.map(h => <label key={h.id}><input type="checkbox" checked={(chosen.habits || []).includes(h.id)} onChange={() => choose('habits',h.id)} /> {h.title}</label>)}</details>
    <DailyCheckIn userId={user?.id} today={today} />
    <details className="v2-section v2-details"><summary>More from today</summary><p>Review your day or explore your existing tracking tools when you need them.</p><Link href="/today/classic">Open the previous Today view →</Link></details>
  </div>
}
