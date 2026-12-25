'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import TaskRow from '@/components/tasks/TaskRow'
import { useOSSlice } from '@/lib/context/OSContext'
import { useTable } from '@/lib/hooks/useTable'
import { getLocalDateStr } from '@/lib/utils/dates'

export default function TasksPage() {
  const { user } = useOSSlice('auth')
  const tasks = useTable('tasks', user?.id, { order: ['created_at', false] })
  const goals = useTable('goals', user?.id)
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [goalId, setGoalId] = useState('')
  const [error, setError] = useState('')
  const today = getLocalDateStr()
  const activeGoals = goals.rows.filter((g) => g.status === 'active')

  const check = ({ error: e }) => setError(e ? `Not saved: ${e.message}` : '')
  const add = async (e) => {
    e.preventDefault()
    if (!title.trim()) return
    const res = await tasks.insert({ title: title.trim(), due_date: due || null, goal_id: goalId || null })
    check(res)
    if (!res.error) setTitle('')
  }
  const open = tasks.rows.filter((t) => t.status === 'pending').sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'))
  const groups = [
    ['Today', open.filter((t) => t.due_date && t.due_date <= today)],
    ['Later', open.filter((t) => !t.due_date || t.due_date > today)],
    ['Done', tasks.rows.filter((t) => t.status === 'completed').slice(0, 30)],
  ]

  return (
    <div className="page-container" style={{ maxWidth: 720 }}>
      <h1 className="page-title text-2xl mb-4">Tasks</h1>
      <form onSubmit={add} className="flex flex-wrap gap-2 mb-5">
        <input className="input" style={{ flex: '1 1 220px' }} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task…" aria-label="Task" />
        <input className="input" style={{ width: 'auto' }} type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
        {activeGoals.length > 0 && (
          <select className="select" style={{ width: 'auto' }} value={goalId} onChange={(e) => setGoalId(e.target.value)} aria-label="Goal">
            <option value="">No goal</option>
            {activeGoals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        )}
        <button type="submit" className="btn btn-primary" disabled={!title.trim()}><Plus size={15} /> Add</button>
      </form>
      {error && <p role="alert" className="text-rose-400 text-sm mb-3">{error}</p>}
      {!tasks.loading && !tasks.rows.length && <p className="text-zinc-500 text-sm">No tasks yet.</p>}
      {groups[0][1].length === 0 && tasks.rows.some((t) => t.completed_at && getLocalDateStr(new Date(t.completed_at)) === today) && (
        <p className="mb-4 text-sm text-emerald-300">Today is clear. Nice work 🎉</p>
      )}
      {groups.map(([label, list]) => list.length > 0 && (
        <section key={label} className="mb-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2">{label}</h2>
          {list.map((t) => (
            <TaskRow key={t.id} task={t} tasks={tasks} onResult={check} goalTitle={goals.rows.find((g) => g.id === t.goal_id)?.title} />
          ))}
        </section>
      ))}
    </div>
  )
}
