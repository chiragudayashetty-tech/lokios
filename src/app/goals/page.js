'use client'

import { useState } from 'react'
import { Trash2, Plus } from 'lucide-react'
import Tap from '@/components/ui/Tap'
import { useOSSlice } from '@/lib/context/OSContext'
import { useTable } from '@/lib/hooks/useTable'
import { celebrateBig, celebrateSmall } from '@/lib/utils/celebrate'

/** A goal with ten steps you fill by tapping. */
function GoalCard({ goal, goals, check }) {
  const done = goal.status === 'completed'
  const pct = done ? 100 : Math.round(goal.progress || 0)

  const setProgress = async (value) => {
    const res = await goals.update(goal.id, { progress: value })
    check(res)
    if (!res.error && value > pct) celebrateSmall(0.5, 0.6)
  }
  const toggleGoal = async () => {
    const res = await goals.update(goal.id, done
      ? { status: 'active', completed_at: null, progress: 0 }
      : { status: 'completed', completed_at: new Date().toISOString(), progress: 100 })
    check(res)
    if (!res.error && !done) celebrateBig()
  }

  return (
    <section className={`goal-card ${done ? 'is-done' : ''}`}>
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <h2 className={`text-base font-semibold ${done ? 'line-through text-zinc-400' : 'text-zinc-100'}`}>{goal.title}</h2>
          <p className="text-xs text-zinc-400">{pct}%{goal.deadline && ` · by ${goal.deadline.slice(0, 10)}`}</p>
        </div>
        <Tap className={`btn btn-sm ${!done && pct === 100 ? 'btn-primary' : 'btn-ghost'}`} onTap={toggleGoal}>{done ? 'Reopen' : 'Done'}</Tap>
        <button type="button" onClick={async () => confirm(`Delete "${goal.title}"?`) && check(await goals.remove(goal.id))} aria-label={`Delete ${goal.title}`} className="text-zinc-500 p-2"><Trash2 size={15} /></button>
      </div>
      {!done && (
        <div className="goal-steps" role="group" aria-label={`${goal.title} progress, ${pct}%`}>
          {Array.from({ length: 10 }, (_, i) => (i + 1) * 10).map((v) => (
            // tapping the last filled step again takes it back
            <Tap key={v} className={pct >= v ? 'is-on' : ''} label={`${v}%`} onTap={() => setProgress(pct === v ? v - 10 : v)} />
          ))}
        </div>
      )}
    </section>
  )
}

export default function GoalsPage() {
  const { user } = useOSSlice('auth')
  const goals = useTable('goals', user?.id)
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
        <button type="submit" hidden />
        <Tap className="btn btn-primary" disabled={!title.trim()} onTap={(e) => e.target.form.requestSubmit()}><Plus size={15} /> Add</Tap>
      </form>
      {error && <p role="alert" className="text-rose-400 text-sm mb-3">{error}</p>}
      {!goals.loading && !goals.rows.length && <p className="text-zinc-500 text-sm">No goals yet.</p>}
      {[...goals.rows].sort((a, b) => (a.status === 'completed') - (b.status === 'completed')).map((g) => (
        <GoalCard key={g.id} goal={g} goals={goals} check={check} />
      ))}
    </div>
  )
}
