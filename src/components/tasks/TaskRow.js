'use client'

import { Check, Trash2 } from 'lucide-react'
import { celebrateSmall, hapticTap } from '@/lib/utils/celebrate'

/** One task: tick (with a small confetti pop), title, its goal, due date, delete. */
export default function TaskRow({ task, goalTitle, tasks, onResult }) {
  const done = task.status === 'completed'
  const toggle = async (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    hapticTap()
    const res = await tasks.update(task.id, done
      ? { status: 'pending', completed_at: null }
      : { status: 'completed', completed_at: new Date().toISOString() })
    onResult(res)
    if (!res.error && !done) celebrateSmall(box.x / window.innerWidth, box.y / window.innerHeight)
  }

  return (
    <div className="flex items-center gap-3 py-2 border-b border-white/[0.07]">
      <button type="button" onClick={toggle} aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
        className={`opal-check ${done ? 'is-done' : ''}`} style={{ minHeight: 26 }}><Check size={13} /></button>
      <span className="flex-1 min-w-0">
        <span className={`block text-sm ${done ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>{task.title}</span>
        {goalTitle && <span className="block text-xs text-sky-400 truncate">{goalTitle}</span>}
      </span>
      {!done && (
        <input type="date" value={task.due_date || ''} aria-label={`Due date of ${task.title}`} className="text-zinc-400 shrink-0" style={{ width: 118, minHeight: 0, padding: 0, border: 0, background: 'transparent', fontSize: 12 }}
          onChange={async (e) => onResult(await tasks.update(task.id, { due_date: e.target.value || null }))} />
      )}
      <button type="button" onClick={async () => confirm(`Delete "${task.title}"?`) && onResult(await tasks.remove(task.id))} aria-label={`Delete ${task.title}`} className="text-zinc-600 p-1 shrink-0"><Trash2 size={14} /></button>
    </div>
  )
}
