'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Plus, Trash2, Eraser, Pencil } from 'lucide-react'
import Tap from '@/components/ui/Tap'
import { useOSSlice } from '@/lib/context/OSContext'
import { createClient } from '@/lib/supabase/client'

const W = 800, H = 1000

/** Freehand drawing on top of a saved picture; reports the new picture after each stroke. */
function Scribble({ initial, onChange }) {
  const ref = useRef(null)
  const last = useRef(null)
  const [erase, setErase] = useState(false)

  useEffect(() => {
    if (!initial) return
    const img = new Image()
    img.onload = () => ref.current?.getContext('2d').drawImage(img, 0, 0)
    img.src = initial
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the picture the note opened with
  }, [])

  const point = (e) => {
    const r = ref.current.getBoundingClientRect()
    return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height)]
  }
  const draw = (e) => {
    if (!last.current) return
    const ctx = ref.current.getContext('2d')
    const next = point(e)
    ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over'
    ctx.strokeStyle = '#e4e4e7'
    ctx.lineWidth = erase ? 40 : 3
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(...last.current)
    ctx.lineTo(...next)
    ctx.stroke()
    last.current = next
  }
  const stop = () => {
    if (!last.current) return
    last.current = null
    onChange(ref.current.toDataURL('image/png'))
  }

  return (
    <div>
      <div className="flex gap-2 mb-2">
        <Tap className={`btn btn-sm ${erase ? 'btn-ghost' : 'btn-secondary'}`} onTap={() => setErase(false)}><Pencil size={13} /> Pen</Tap>
        <Tap className={`btn btn-sm ${erase ? 'btn-secondary' : 'btn-ghost'}`} onTap={() => setErase(true)}><Eraser size={13} /> Eraser</Tap>
      </div>
      <canvas ref={ref} width={W} height={H} aria-label="Scribble area" className="w-full rounded-xl border border-white/[0.1]" style={{ touchAction: 'none' }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); last.current = point(e); draw(e) }}
        onPointerMove={draw} onPointerUp={stop} onPointerCancel={stop} />
    </div>
  )
}

/** Autosaves a second after the last change, and when the note is closed. */
function Editor({ note, userId, onClose }) {
  const [first] = useState(() => ({ title: note.title || '', text: note.content?.text || '', sketch: note.content?.sketch || null }))
  const data = useRef({ ...first })
  const dirty = useRef(false)
  const timer = useRef(null)
  const [status, setStatus] = useState('')

  const save = useCallback(async () => {
    clearTimeout(timer.current)
    if (!dirty.current) return true
    dirty.current = false
    const { title, text, sketch } = data.current
    // shortcut: no offline queue, the note stays on screen until a save works
    const { error } = await createClient().from('workspace_documents')
      .upsert({ id: note.id, user_id: userId, title, content: { text, sketch }, updated_at: new Date().toISOString() })
    if (error) dirty.current = true
    setStatus(error ? 'Not saved. Check your internet and keep this note open.' : 'Saved')
    return !error
  }, [note.id, userId])

  useEffect(() => {
    const warn = (e) => { if (dirty.current) e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => { window.removeEventListener('beforeunload', warn); save() }
  }, [save])

  const change = (patch) => {
    Object.assign(data.current, patch)
    dirty.current = true
    setStatus('')
    clearTimeout(timer.current)
    timer.current = setTimeout(save, 1000)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <button type="button" className="btn btn-ghost btn-sm" onClick={async () => (await save()) && onClose()}><ArrowLeft size={14} /> Notes</button>
        <span role="status" className="text-xs text-zinc-500">{status}</span>
      </div>
      <input className="input" defaultValue={first.title} onChange={(e) => change({ title: e.target.value })} placeholder="Title" aria-label="Title" />
      <textarea className="input" rows={8} defaultValue={first.text} onChange={(e) => change({ text: e.target.value })} placeholder="Type anything…" aria-label="Note" />
      <Scribble initial={first.sketch} onChange={(sketch) => change({ sketch })} />
    </div>
  )
}

/** Notes used to live only in this browser; copy them to the database once. */
async function importLocalNotes(sb, userId) {
  const flag = `lokios_notes_imported_${userId}`
  let old = []
  try {
    if (localStorage.getItem(flag)) return
    old = JSON.parse(localStorage.getItem(`lokios_topic_notes_${userId}`) || '[]')
  } catch { return }
  if (old.length) {
    // ids are saved first, so a reload halfway through writes the same rows again instead of copies
    old = old.map((n) => ({ ...n, docId: n.docId || crypto.randomUUID() }))
    localStorage.setItem(`lokios_topic_notes_${userId}`, JSON.stringify(old))
    const { error } = await sb.from('workspace_documents').upsert(old.map((n) => ({ id: n.docId, user_id: userId, title: n.title, content: { text: n.body || '' } })), { onConflict: 'id', ignoreDuplicates: true })
    if (error) return
  }
  localStorage.setItem(flag, '1')
}

export default function NotesPage() {
  const { user } = useOSSlice('auth')
  const userId = user?.id
  const [notes, setNotes] = useState(null)
  const [open, setOpen] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const sb = createClient()
    await importLocalNotes(sb, userId)
    const { data, error: e } = await sb.from('workspace_documents').select('id, title, content, updated_at')
      .eq('user_id', userId).is('archived_at', null).order('updated_at', { ascending: false })
    setError(e ? `Could not load notes: ${e.message}` : '')
    setNotes(data || [])
  }, [userId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once signed in
    if (userId && !open) load()
  }, [userId, open, load])

  const remove = async (n) => {
    if (!confirm(`Delete "${n.title || 'Untitled'}"?`)) return
    const { error: e } = await createClient().from('workspace_documents').update({ archived_at: new Date().toISOString() }).eq('id', n.id)
    if (e) return setError(`Not deleted: ${e.message}`)
    load()
  }

  return (
    <div className="page-container" style={{ maxWidth: 720 }}>
      {open ? <Editor key={open.id} note={open} userId={userId} onClose={() => setOpen(null)} /> : (
        <>
          <div className="flex items-center justify-between mb-4">
            <h1 className="page-title text-2xl">Notes</h1>
            <Tap className="btn btn-primary" onTap={() => setOpen({ id: crypto.randomUUID() })}><Plus size={15} /> New note</Tap>
          </div>
          {error && <p role="alert" className="text-rose-400 text-sm mb-3">{error}</p>}
          {notes?.length === 0 && <p className="text-zinc-500 text-sm">No notes yet.</p>}
          {notes?.map((n) => (
            <div key={n.id} className="note-card">
              <button type="button" className="flex-1 min-w-0 text-left" onClick={() => setOpen(n)}>
                <div className="text-sm font-medium text-zinc-100 truncate">{n.title || 'Untitled'}</div>
                <div className="text-xs text-zinc-500 truncate">{n.content?.text || (n.content?.sketch ? 'Scribble' : '')}</div>
              </button>
              <button type="button" onClick={() => remove(n)} aria-label={`Delete ${n.title || 'note'}`} className="text-zinc-600 p-1"><Trash2 size={14} /></button>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
