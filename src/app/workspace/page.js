'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useEditor, EditorContent } from '@tiptap/react'
import { TableKit } from '@tiptap/extension-table'
import ParentPicker from '@/components/v2/ParentPicker'
import { documentText, goalRollups, parentOptions } from '@/lib/intelligence/hierarchy.mjs'
import DocumentAttachments from '@/components/v2/DocumentAttachments'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import { useOSSlice } from '@/lib/context/OSContext'
import { useMilestones } from '@/lib/hooks/useMilestones'
import { isActiveGoal, progressOf } from '@/lib/utils/missions'
import { createClient } from '@/lib/supabase/client'

function DocumentEditor({ doc, userId, onSaved, onClose }) {
  const [title, setTitle] = useState(doc.title)
  const [state, setState] = useState('Saved')
  const version = useRef(doc.version)
  const dirty = useRef(false)
  const inFlight = useRef(false)
  const titleRef = useRef(title)
  const timer = useRef(null)
  const draftKey = `lokios_draft_${userId}_${doc.id}`
  const editor = useEditor({ immediatelyRender: false, extensions: [StarterKit, TableKit, Placeholder.configure({ placeholder: 'Start writing…' }), TaskList, TaskItem.configure({ nested: true })], content: doc.content, onUpdate: ({ editor: current }) => { dirty.current = true; setState('Unsaved changes'); try { localStorage.setItem(draftKey, JSON.stringify({ title: titleRef.current, content: current.getJSON(), version: version.current })) } catch {} } })
  useEffect(() => {
    if (!editor) return
    const restoreTimer = setTimeout(() => {
    try {
      const raw = localStorage.getItem(draftKey)
      if (!raw) return
      const draft = JSON.parse(raw)
      if (draft.version === doc.version && confirm('An unsaved local draft was found. Restore it?')) {
        titleRef.current = draft.title; setTitle(draft.title); editor.commands.setContent(draft.content); dirty.current = true; setState('Unsaved changes')
      }
    } catch { /* Keep the server copy available if local storage is unavailable. */ }
    }, 0)
    return () => clearTimeout(restoreTimer)
  }, [editor, draftKey, doc.version])
  const save = useCallback(async () => {
    if (!editor || !dirty.current || inFlight.current) return
    if (!navigator.onLine) {
      setState('Offline · draft kept on this device')
      return
    }
    inFlight.current = true; dirty.current = false; setState('Saving…')
    const body = { title: titleRef.current.trim() || 'Untitled', content: editor.getJSON(), version: version.current + 1, updated_at: new Date().toISOString() }
    const { data, error } = await createClient().from('workspace_documents').update(body).eq('id', doc.id).eq('user_id', userId).eq('version', version.current).select().maybeSingle()
    inFlight.current = false
    if (error || !data) { dirty.current = true; setState(error ? `Save failed: ${error.message}` : 'Conflict: this page changed elsewhere. Copy your text before reloading.'); return }
    version.current = data.version
    onSaved(data)
    try {
      if (dirty.current) {
        localStorage.setItem(draftKey, JSON.stringify({
          title: titleRef.current,
          content: editor.getJSON(),
          version: data.version,
        }))
      } else {
        localStorage.removeItem(draftKey)
      }
    } catch { /* The active editor still has the draft. */ }
    setState(dirty.current ? 'Unsaved changes' : 'Saved')
  }, [doc.id, draftKey, editor, onSaved, userId])
  useEffect(() => { if (state !== 'Unsaved changes') return; timer.current = setTimeout(save, 900); return () => clearTimeout(timer.current) }, [state, title, save])
  useEffect(() => {
    window.addEventListener('online', save)
    return () => window.removeEventListener('online', save)
  }, [save])
  useEffect(() => { const warn = e => { if (dirty.current || inFlight.current) { e.preventDefault(); e.returnValue = '' } }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn) }, [])
  function close() { if ((dirty.current || inFlight.current) && !confirm('This page has unsaved changes. Close anyway?')) return; onClose() }
  return <div className="v2-editor"><div className="v2-row"><button className="v2-link-button" onClick={close}>← All pages</button><span aria-live="polite">{state}</span><button className="v2-link-button" onClick={save}>Save</button></div><input className="v2-doc-title" aria-label="Page title" value={title} onChange={e => { titleRef.current = e.target.value; setTitle(e.target.value); dirty.current = true; setState('Unsaved changes'); try { localStorage.setItem(draftKey, JSON.stringify({ title: e.target.value, content: editor?.getJSON() || doc.content, version: version.current })) } catch {} }}/><div className="v2-toolbar" role="toolbar" aria-label="Formatting"><button onClick={() => editor?.chain().focus().toggleBold().run()}><b>B</b></button><button onClick={() => editor?.chain().focus().toggleItalic().run()}><i>I</i></button><button onClick={() => editor?.chain().focus().toggleHeading({level: 2}).run()}>H2</button><button onClick={() => editor?.chain().focus().toggleBulletList().run()}>List</button><button onClick={() => editor?.chain().focus().toggleTaskList().run()}>Checklist</button><button onClick={() => editor?.chain().focus().toggleBlockquote().run()}>Quote</button><button onClick={() => editor?.chain().focus().toggleCodeBlock().run()}>Code</button></div><details className="v2-chooser"><summary>Table tools</summary><div className="v2-toolbar">
<button onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 2 }).run()}>Insert table</button>
<button onClick={() => editor?.chain().focus().addRowAfter().run()}>Add row</button>
<button onClick={() => editor?.chain().focus().addColumnAfter().run()}>Add column</button>
<button onClick={() => editor?.chain().focus().deleteTable().run()}>Delete table</button>
</div></details><EditorContent editor={editor} /><DocumentAttachments userId={userId} documentId={doc.id} /></div>
}
export default function WorkspacePage() {
  const { user } = useOSSlice('auth')
  const { goals = [] } = useOSSlice('goals')
  const { tasks = [] } = useOSSlice('tasks')
  const { list: milestones } = useMilestones()
  const rollups = goalRollups(goals, milestones, tasks)
  const projects = goals.filter(isActiveGoal)
  const [docs, setDocs] = useState([])
  const [selected, setSelected] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [showTrash, setShowTrash] = useState(false)
  const [query, setQuery] = useState('')
  const userId = user?.id
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    createClient().from('workspace_documents').select('*').eq('user_id', userId).order('updated_at', {ascending:false}).then(({data, error}) => { if (cancelled) return; if (error) setError(error.message); else { setDocs(data || []); setError('') } setLoading(false) })
    return () => { cancelled = true }
  }, [userId])
  const updateLocal = useCallback(doc => setDocs(current => current.map(d => d.id === doc.id ? doc : d)), [])
  async function create(parentId = null, template = false) { const {data,error} = await createClient().from('workspace_documents').insert({user_id:user.id,parent_id:parentId,title:template ? 'Meeting notes' : 'Untitled', ...(template ? { content: { type:'doc', content:['Agenda', 'Decisions', 'Next steps'].flatMap(text => [{type:'heading',attrs:{level:2},content:[{type:'text',text}]},{type:'paragraph'}]) } } : {})}).select().single(); if(error) setError(error.message); else {setDocs(d => [data,...d]); setSelected(data)} }
  async function archive(doc, restore = false) { const {data,error} = await createClient().from('workspace_documents').update({archived_at:restore ? null : new Date().toISOString(), version:doc.version + 1, updated_at:new Date().toISOString()}).eq('id',doc.id).eq('user_id',user.id).eq('version',doc.version).select().maybeSingle(); if(error || !data) setError(error?.message || 'This page changed elsewhere. Reload and try again.'); else updateLocal(data) }
  async function favorite(doc) {
    const { data, error } = await createClient().from('workspace_documents').update({ is_favorite: !doc.is_favorite }).eq('id', doc.id).eq('user_id', user.id).select().single()
    if (error) setError(error.message)
    else updateLocal(data)
  }
  async function moveDocument(doc, parentId) {
    const { data, error } = await createClient().from('workspace_documents')
      .update({ parent_id: parentId, version: doc.version + 1, updated_at: new Date().toISOString() })
      .eq('id', doc.id).eq('user_id', user.id).eq('version', doc.version).select().maybeSingle()
    if (error || !data) throw new Error(error?.message || 'This page changed elsewhere. Reload and try again.')
    updateLocal(data)
  }
  if(selected) return <DocumentEditor key={selected.id} doc={selected} userId={user.id} onSaved={updateLocal} onClose={() => setSelected(null)}/>
  const visible = docs.filter(d => Boolean(d.archived_at) === showTrash && `${d.title} ${documentText(d.content)}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => Number(!!b.is_favorite) - Number(!!a.is_favorite))
  return <div className="v2-page"><header className="v2-page-head"><h1>Workspace</h1></header><div className="v2-row"><input aria-label="Search pages" placeholder="Search pages" value={query} onChange={e => setQuery(e.target.value)}/><button className="v2-primary" onClick={() => create()}>New page</button></div><details className="v2-chooser"><summary>Templates</summary><button className="v2-link-button" onClick={() => create(null, true)}>Meeting notes</button></details><div className="v2-work-links"><Link href="/tasks">Tasks →</Link><Link href="/brain-dump">Ideas →</Link><Link href="/work">Work log →</Link><Link href="/business">Business finance →</Link><Link href="/settings">Settings →</Link><Link href="/profile">Profile →</Link></div>{projects.length > 0 && <details className="v2-chooser"><summary>Projects</summary><ul className="v2-milestones">{projects.map(project => <li key={project.id}>
    <Link href={`/goals/${project.id}`}>{project.title}</Link>
    <progress aria-label={`Progress for ${project.title}`} max={100} value={rollups.get(project.id).total ? Math.round(100 * rollups.get(project.id).done / rollups.get(project.id).total) : progressOf(project, milestones, tasks)} />
  </li>)}</ul></details>}<div className="v2-row"><h2>{showTrash ? 'Archive' : 'Pages'}</h2><button className="v2-link-button" onClick={() => setShowTrash(!showTrash)}>{showTrash ? 'Back to pages' : 'Archive'}</button></div>{loading ? <p>Loading pages…</p> : error ? <p role="alert">Could not load workspace: {error}. The workspace migration may need to be applied in a test database.</p> : !visible.length ? <div className="v2-empty">{showTrash ? 'No archived pages.' : 'Create a page to get started.'}</div> : <div className="v2-list">{visible.map(d => <div key={d.id}><div className="v2-item"><button className="v2-doc-link" onClick={() => setSelected(d)}>{d.parent_id && (docs.find(parent => parent.id === d.parent_id)?.title || 'Parent') + ' / '}{d.title}</button>{!showTrash && <button className="v2-link-button" aria-label={d.is_favorite ? 'Remove favorite' : 'Favorite'} aria-pressed={!!d.is_favorite} onClick={() => favorite(d)}>{d.is_favorite ? '★' : '☆'}</button>}{!showTrash && <button className="v2-link-button" onClick={() => create(d.id)}>Add child</button>}<button className="v2-link-button" onClick={() => archive(d,showTrash)}>{showTrash ? 'Restore' : 'Archive'}</button></div>{!showTrash && <ParentPicker key={d.parent_id || 'root'} label="Move page" record={d} parentKey="parent_id" options={parentOptions(docs, d.id, 'parent_id').filter(parent => !parent.archived_at)} onSave={parent => moveDocument(d, parent)} />}</div>)}</div>}</div>
}
