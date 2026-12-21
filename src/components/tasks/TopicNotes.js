'use client'

import { useMemo, useState } from 'react'
import { FolderOpen, Plus, Trash2, StickyNote, Target, CheckSquare } from 'lucide-react'
import { SUGGESTED_TOPICS, addTopicNote, deleteTopicNote } from '@/lib/utils/focusRules'

export default function TopicNotes({ userId, notes = [], tasks = [], goals = [], taskTopics = {}, goalTopics = {} }) {
  const [selectedTopic, setSelectedTopic] = useState('All')
  const [topic, setTopic] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')

  const topics = useMemo(() => {
    const set = new Set([
      ...SUGGESTED_TOPICS,
      ...notes.map((n) => n.topic || 'General'),
      ...Object.values(taskTopics || {}),
      ...Object.values(goalTopics || {}),
    ])
    return ['All', ...Array.from(set).filter(Boolean).sort()]
  }, [notes, taskTopics, goalTopics])

  const linkedCounts = useMemo(() => {
    const tName = selectedTopic
    if (tName === 'All') {
      return {
        tasks: tasks.filter((t) => !['completed', 'cancelled', 'failed'].includes(t.status) && taskTopics?.[t.id]).length,
        goals: goals.filter((g) => !['completed', 'cancelled', 'failed'].includes(g.status) && goalTopics?.[g.id]).length,
      }
    }
    return {
      tasks: tasks.filter((t) => !['completed', 'cancelled', 'failed'].includes(t.status) && taskTopics?.[t.id] === tName).length,
      goals: goals.filter((g) => !['completed', 'cancelled', 'failed'].includes(g.status) && goalTopics?.[g.id] === tName).length,
    }
  }, [selectedTopic, tasks, goals, taskTopics, goalTopics])

  const visible = useMemo(() => {
    if (selectedTopic === 'All') return notes
    return notes.filter((n) => (n.topic || 'General') === selectedTopic)
  }, [notes, selectedTopic])

  const handleAdd = (e) => {
    e.preventDefault()
    if (!title.trim() && !body.trim()) return
    addTopicNote(userId, {
      topic: topic.trim() || (selectedTopic !== 'All' ? selectedTopic : 'General'),
      title: title.trim(),
      body: body.trim(),
    })
    setTitle('')
    setBody('')
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Quick add note card */}
      <form onSubmit={handleAdd} className="opal-3d-card p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <StickyNote size={14} className="text-amber" /> New note
          </div>
          <span className="text-[11px] text-slate-400">
            {(linkedCounts.tasks > 0 || linkedCounts.goals > 0) && (
              <>
                {linkedCounts.tasks} task{linkedCounts.tasks === 1 ? '' : 's'} · {linkedCounts.goals} goal{linkedCounts.goals === 1 ? '' : 's'}
              </>
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {SUGGESTED_TOPICS.map((t) => {
            const active = (topic || (selectedTopic !== 'All' ? selectedTopic : '')) === t
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTopic(t)}
                className={`opal-tap shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-violet-500/25 border-violet-400/50 text-white'
                    : 'bg-white/[0.04] border-white/[0.08] text-slate-300'
                }`}
              >
                {t}
              </button>
            )
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Custom topic…"
            list="lokios-note-topics"
            className="rounded-2xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400/60"
          />
          <datalist id="lokios-note-topics">
            {topics.filter((t) => t !== 'All').map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note title…"
            className="sm:col-span-2 rounded-2xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400/60"
          />
        </div>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={2}
          placeholder="Capture a quick thought or plan…"
          className="rounded-2xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400/60"
        />
        <div className="flex justify-end">
          <button type="submit" disabled={!title.trim() && !body.trim()} className="opal-3d-btn">
            <Plus size={16} /> Save note
          </button>
        </div>
      </form>

      {/* Topic filter chips (scrollable on iPhone) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {topics.map((t) => {
          const active = selectedTopic === t
          const noteCount = t === 'All' ? notes.length : notes.filter((n) => (n.topic || 'General') === t).length
          return (
            <button
              key={t}
              type="button"
              onClick={() => setSelectedTopic(t)}
              className={`opal-tap shrink-0 px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors ${
                active
                  ? 'bg-white/15 border-white/30 text-white'
                  : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
              }`}
            >
              {t} {noteCount > 0 ? `· ${noteCount}` : ''}
            </button>
          )
        })}
      </div>

      {/* Connected summary pill for selected topic */}
      {selectedTopic !== 'All' && (linkedCounts.tasks > 0 || linkedCounts.goals > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          {linkedCounts.goals > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-200">
              <Target size={12} /> {linkedCounts.goals} active goal{linkedCounts.goals === 1 ? '' : 's'} in {selectedTopic}
            </span>
          )}
          {linkedCounts.tasks > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-200">
              <CheckSquare size={12} /> {linkedCounts.tasks} open task{linkedCounts.tasks === 1 ? '' : 's'} in {selectedTopic}
            </span>
          )}
        </div>
      )}

      {/* Notes list */}
      {visible.length === 0 ? (
        <div className="opal-3d-card p-8 text-center text-slate-400 text-sm">
          <FolderOpen size={22} className="mx-auto mb-2 opacity-60" />
          No notes in {selectedTopic} yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visible.map((n) => (
            <div key={n.id} className="opal-3d-card p-4 flex flex-col gap-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/30 text-violet-200 mb-1.5">
                    {n.topic || 'General'}
                  </span>
                  <h3 className="font-display font-bold text-sm text-white leading-snug">{n.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => deleteTopicNote(userId, n.id)}
                  className="opal-tap text-slate-500 hover:text-rose-400 p-2 -mr-1 -mt-1"
                  aria-label="Delete note"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              {n.body && (
                <p className="text-xs text-slate-300/90 whitespace-pre-wrap leading-relaxed">
                  {n.body}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
