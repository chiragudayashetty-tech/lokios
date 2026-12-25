'use client'

import { useState } from 'react'
import { Trash2, Plus } from 'lucide-react'
import TaskRow from '@/components/tasks/TaskRow'
import { useOSSlice } from '@/lib/context/OSContext'
import { useTable } from '@/lib/hooks/useTable'
import { celebrateBig } from '@/lib/utils/celebrate'

/** A goal with its progress bar, its tasks, and a box to add the next one. */
function GoalCard({ goal, goals, tasks, check }) {
  const [next, setNext] = useState('')
  const done = goal.status === 'completed'
  const linked = tasks.rows.filter((t) => t.goal_id === goal.id && t.status !== 'cancelled')
  const finished = linked.filter((t) => t.status === 'completed').length
  const pct = done ? 100 : linked.length ? Math.round((finished / linked.length) * 100) : 0

  const addTask = async (e) => {
    e.preventDefault()
    if (!next.trim()) return
    const res = await tasks.insert({ title: next.trim(), goal_id: goal.id })
    check(res)
    if (!res.error) setNext('')
  }
  const toggleGoal = async () => {
    const res = await goals.update(goal.id, done
      ? { status: 'active', completed_at: null, progress: 0 }
      : { status: 'completed', completed_at: new Date().toISOString(), progress: 100 })
    check(res)
    if (!res.error && !done) celebrateBig()
  }

  return (
    <section className="mb-4 p-4 rounded-2xl border border-white/[0.08]">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <h2 className={`text-base font-semibold ${done ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>{goal.title}</h2>
          <p className="text-xs text-zinc-500">{finished}/{linked.length} tasks{goal.deadline && ` · by ${goal.deadline.slice(0, 10)}`}</p>
        </div>
        <button type="button" className={`btn btn-sm ${!done && pct === 100 ? 'btn-primary' : 'btn-ghost'}`} onClick={toggleGoal}>{done ? 'Reopen' : 'Done'}</button>
        <button type="button" onClick={async () => confirm(`Delete "${goal.title}"? Its tasks are kept.`) && check(await goals.remove(goal.id))} aria-label={`Delete ${goal.title}`} className="text-zinc-600 p-1"><Trash2 size={14} /></button>
      </div>
      <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${goal.title} progress`} className="h-2 my-3 rounded-full bg-white/[0.08] overflow-hidden">
        <div className="h-full rounded-full bg-emerald-400 transition-all duration-700" style={{ width: `${pct}%` }} />
      </div>
      {!done && (
        <>
          {linked.map((t) => <TaskRow key={t.id} task={t} tasks={tasks} onResult={check} />)}
          <form onSubmit={addTask} className="flex gap-2 mt-3">
            <input className="input" value={next} onChange={(e) => setNext(e.target.value)} placeholder="Next step for this goal…" aria-label={`New task for ${goal.title}`} />
            <button type="submit" className="btn btn-secondary btn-sm" disabled={!next.trim()} aria-label={`Add task to ${goal.title}`}><Plus size={15} /></button>
          </form>
        </>
      )}
    </section>
  )
}

export default function GoalsPage() {
  const { user } = useOSSlice('auth')
  const goals = useTable('goals', user?.id)
  const tasks = useTable('tasks', user?.id)
  const [title, setTitle] = useState('')
  const [deadline, setDeadline] = useState('')
  const [error, setError] = useState('')

  const check = ({ error: e }) => setError(e ? `Not saved: ${e.message}` : '')
  const add = async (e) => {
    e.preventDefault()
    if (!title.trim()) return
    const res = await goals.insert({ title: title.trim(), deadline: deadline || null, type: 'side_quest' })
    check(res)
    if (!res.error) setTitle('')
  }

  return (
    <div className="page-container" style={{ maxWidth: 720 }}>
      <h1 className="page-title text-2xl mb-4">Goals</h1>
      <form onSubmit={add} className="flex flex-wrap gap-2 mb-5">
        <input className="input" style={{ flex: '1 1 220px' }} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a goal…" aria-label="Goal" />
        <input className="input" style={{ width: 'auto' }} type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} aria-label="Deadline" />
        <button type="submit" className="btn btn-primary" disabled={!title.trim()}><Plus size={15} /> Add</button>
      </form>
      {error && <p role="alert" className="text-rose-400 text-sm mb-3">{error}</p>}
      {!goals.loading && !goals.rows.length && <p className="text-zinc-500 text-sm">No goals yet.</p>}
      {[...goals.rows].sort((a, b) => (a.status === 'completed') - (b.status === 'completed')).map((g) => (
        <GoalCard key={g.id} goal={g} goals={goals} tasks={tasks} check={check} />
      ))}
    </div>
  )
}
