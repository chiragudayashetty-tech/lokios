'use client'

import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Plus, Trash2, ArrowUpRight, FolderOpen } from 'lucide-react'
import AppShell from '@/components/layout/AppShell'
import { useOSSlice } from '@/lib/context/OSContext'
import { getAppDateStr } from '@/lib/utils/appDate'
import { hapticSuccess, hapticTap } from '@/lib/utils/celebrate'
import {
  SUGGESTED_TOPICS,
  MAX_DAILY_TASKS,
  getTopicNotes,
  addTopicNote,
  deleteTopicNote,
  addSubtask,
  getTodayTasks,
} from '@/lib/utils/focusRules'

export default function NotesPage() {
  const { user } = useOSSlice('auth')
  const { tasks = [], addTask } = useOSSlice('tasks')
  const today = getAppDateStr()

  const [tick, setTick] = useState(0)
  const [selectedTopic, setSelectedTopic] = useState('All')
  const [topic, setTopic] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [targetTaskId, setTargetTaskId] = useState('')
  const [statusMsg, setStatusMsg] = useState('')

  useEffect(() => {
    const onRules = () => setTick((n) => n + 1)
    window.addEventListener('lokios:focus-rules-changed', onRules)
    return () => window.removeEventListener('lokios:focus-rules-changed', onRules)
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const notes = useMemo(() => getTopicNotes(user?.id), [user?.id, tick])
  const openTasks = useMemo(() => tasks.filter((t) => !['completed', 'cancelled', 'failed'].includes(t.status)), [tasks])
  const todayCount = useMemo(() => getTodayTasks(tasks, today).length, [tasks, today])

  const topics = useMemo(() => {
    const s = new Set([...SUGGESTED_TOPICS, ...notes.map((n) => n.topic || 'General')])
    return ['All', ...Array.from(s)]
  }, [notes])

  const visible = useMemo(
    () => (selectedTopic === 'All' ? notes : notes.filter((n) => (n.topic || 'General') === selectedTopic)),
    [notes, selectedTopic]
  )

  const flash = (msg) => {
    setStatusMsg(msg)
    setTimeout(() => setStatusMsg(''), 2000)
  }

  const handleSave = (e) => {
    e.preventDefault()
    if (!title.trim() && !body.trim()) return
    addTopicNote(user?.id, {
      topic: topic.trim() || (selectedTopic !== 'All' ? selectedTopic : 'General'),
      title: title.trim(),
      body: body.trim(),
    })
    hapticSuccess()
    setTitle('')
    setBody('')
    flash('Saved to Notes')
  }

  const handlePushAsSubtask = (note) => {
    const taskId = targetTaskId || openTasks[0]?.id
    if (!taskId) return flash('Add a task first')
    addSubtask(user?.id, taskId, note.title)
    hapticSuccess()
    flash('Added as subtask')
  }

  const handleCreateTask = async (note) => {
    if (todayCount >= MAX_DAILY_TASKS) return flash('Task cap 3/3 reached')
    await addTask?.({ title: note.title, due_date: today, status: 'pending', difficulty: 'MEDIUM' })
    hapticSuccess()
    flash('Sent to Tasks')
  }

  return (
    <AppShell>
      <div className="page-container" style={{ maxWidth: 740 }}>
        <header className="flex items-end justify-between gap-3 mb-5">
          <div>
            <h1 className="page-title text-2xl sm:text-3xl">Notes</h1>
            <p className="page-subtitle">Brainstorm freely &amp; send ideas straight into Tasks.</p>
          </div>
          {statusMsg && (
            <span className="text-xs font-semibold text-sky-300">{statusMsg}</span>
          )}
        </header>

        {/* Flexible Brainstorm Composer */}
        <form onSubmit={handleSave} className="opal-3d-card p-4 mb-5 space-y-3">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {SUGGESTED_TOPICS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => { hapticTap(); setTopic(t) }}
                className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                  topic === t ? 'bg-sky-400/15 border-sky-400/40 text-sky-300' : 'border-white/[0.08] text-zinc-400'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Topic…"
              className="rounded-xl bg-black border border-white/[0.1] px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-sky-400/60"
            />
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Idea or plan title…"
              className="sm:col-span-2 rounded-xl bg-black border border-white/[0.1] px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-sky-400/60"
            />
          </div>

          <textarea
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Brainstorm freely — outline steps, thoughts, plans…"
            className="w-full rounded-xl bg-black border border-white/[0.1] px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-sky-400/60 leading-relaxed"
          />

          <div className="flex justify-end">
            <button type="submit" disabled={!title.trim() && !body.trim()} className="opal-3d-btn min-h-[40px] text-xs">
              <Plus size={14} /> Save note
            </button>
          </div>
        </form>

        {/* Topic filters + target task picker for quick subtask conversion */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-4">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {topics.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSelectedTopic(t)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border ${
                  selectedTopic === t ? 'bg-white/12 border-white/25 text-white' : 'border-white/[0.08] text-zinc-500'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {openTasks.length > 0 && (
            <select
              value={targetTaskId}
              onChange={(e) => setTargetTaskId(e.target.value)}
              aria-label="Target task for subtasks"
              className="rounded-xl bg-[#0a0a0d] border border-white/[0.09] px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-sky-400/60"
            >
              {openTasks.map((t) => (
                <option key={t.id} value={t.id}>Subtask → {t.title}</option>
              ))}
            </select>
          )}
        </div>

        {/* Notes grid */}
        {visible.length === 0 ? (
          <div className="opal-3d-card p-10 text-center text-sm text-zinc-500">
            <FolderOpen size={22} className="mx-auto mb-2 opacity-50" />
            Nothing here yet. Dump your thoughts above.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visible.map((n) => (
              <motion.div
                key={n.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="opal-3d-card p-4 flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                      {n.topic || 'General'}
                    </span>
                    <h3 className="font-semibold text-sm text-white mt-0.5 leading-snug">{n.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteTopicNote(user?.id, n.id)}
                    className="text-zinc-600 hover:text-rose-400 p-1 shrink-0"
                    aria-label="Delete note"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                {n.body && (
                  <p className="text-xs text-zinc-400 whitespace-pre-wrap leading-relaxed flex-1">
                    {n.body}
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => handlePushAsSubtask(n)}
                    className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-sky-400/15 hover:text-sky-300 text-[11px] font-medium text-zinc-300 inline-flex items-center gap-1"
                  >
                    <Plus size={11} /> Add as subtask
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreateTask(n)}
                    disabled={todayCount >= MAX_DAILY_TASKS}
                    className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-emerald-400/15 hover:text-emerald-300 text-[11px] font-medium text-zinc-300 inline-flex items-center gap-1 disabled:opacity-35"
                  >
                    <ArrowUpRight size={11} /> To Tasks
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  )
}
