'use client'

import { useState } from 'react'
import { Trash2, Plus } from 'lucide-react'
import { useOSSlice } from '@/lib/context/OSContext'
import { useTable } from '@/lib/hooks/useTable'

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
      {goals.rows.map((g) => {
        const linked = tasks.rows.filter((t) => t.goal_id === g.id && t.status !== 'cancelled')
        const done = g.status === 'completed'
        return (
          <div key={g.id} className="flex items-center gap-3 py-3 border-b border-white/[0.07]">
            <div className="flex-1">
              <div className={`text-sm font-medium ${done ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>{g.title}</div>
              <div className="text-xs text-zinc-500">
                {linked.filter((t) => t.status === 'completed').length}/{linked.length} tasks
                {g.deadline && ` · by ${g.deadline.slice(0, 10)}`}
              </div>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={async () => check(await goals.update(g.id, done
              ? { status: 'active', completed_at: null, progress: 0 }
              : { status: 'completed', completed_at: new Date().toISOString(), progress: 100 }))}>{done ? 'Reopen' : 'Done'}</button>
            <button type="button" onClick={async () => confirm(`Delete "${g.title}"?`) && check(await goals.remove(g.id))} aria-label={`Delete ${g.title}`} className="text-zinc-600 p-1"><Trash2 size={14} /></button>
          </div>
        )
      })}
    </div>
  )
}
