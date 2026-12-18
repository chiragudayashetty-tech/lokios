'use client'
import Link from 'next/link'
import { useState } from 'react'
import MissionForm from '@/components/goals/MissionForm'
import { useOSSlice } from '@/lib/context/OSContext'
export default function PlansPage() {
  const [form, setForm] = useState(null)
  const { goals = [], loading, error, addGoal, updateGoal } = useOSSlice('goals')
  const { tasks = [] } = useOSSlice('tasks')
  const active = goals.filter(g => !['completed','cancelled','failed'].includes(g.status))
  return <div className="v2-page"><header className="v2-page-head"><span className="v2-eyebrow">THE BIG PICTURE</span><h1>Plans</h1><p>Keep your direction clear, one step at a time.</p></header><div className="v2-row"><h2>Active goals</h2><div className="v2-row"><button className="v2-primary" onClick={() => setForm({})}>New goal</button><Link href="/goals">Manage →</Link></div></div>{loading ? <p>Loading plans…</p> : error ? <p role="alert">{error}</p> : active.length ? <div className="v2-plan-grid">{active.map(g => { const linked = tasks.filter(t => t.goal_id === g.id); const done = linked.filter(t => t.status === 'completed').length; return <div className="v2-plan" key={g.id}><span className="v2-eyebrow">{g.type?.replaceAll('_',' ') || 'GOAL'}</span><h3>{g.title}</h3><p>{g.description || 'Open to add details and milestones.'}</p><small>{linked.length ? `${done} of ${linked.length} linked tasks complete` : 'No linked tasks yet'}</small><div className="v2-row"><button className="v2-link-button" onClick={() => setForm(g)}>Edit</button><Link href={`/goals/${g.id}`}>Open details →</Link></div></div> })}</div> : <div className="v2-empty">No active goals yet. <Link href="/goals">Create a goal</Link> to get started.</div>}<details className="v2-section v2-details"><summary>Planning tools</summary><p>Use the existing goals view to edit milestones, dates and associations.</p><Link href="/goals">Open goals →</Link></details>{form && <MissionForm key={form.id || 'new'} open goal={form.id ? form : undefined} extras={goals.length === 0 || 'why' in goals[0]} onClose={() => setForm(null)} onSave={async payload => {
    if (form.id) { const data = await updateGoal(form.id, payload); return data ? { data } : { error: { message: 'Could not save goal' } } }
    let result = await addGoal(payload)
    if (result?.error && 'why' in payload && /why|cover|column/i.test(result.error.message || '')) { const basics = { ...payload }; delete basics.why; delete basics.cover; result = await addGoal(basics) }
    return result
  }}/>}</div>
}
