'use client'
import Link from 'next/link'
import { Fragment, useState } from 'react'
import { useSettings } from '@/lib/hooks/useSettings'
import { getSettings, saveSettings } from '@/lib/settings'
import ParentPicker from '@/components/v2/ParentPicker'
import { goalRollups, parentOptions } from '@/lib/intelligence/hierarchy.mjs'
import MissionForm from '@/components/goals/MissionForm'
import { useOSSlice } from '@/lib/context/OSContext'
import { useMilestones } from '@/lib/hooks/useMilestones'
import { deadlineOf, milestonesOf, progressOf } from '@/lib/utils/missions'

function periods(goal) {
  if (goal.periodPath) return goal.periodPath
  const deadline = deadlineOf(goal)?.slice(0, 10)
  if (!deadline) return ['Undated']
  const day = new Date(deadline + 'T12:00:00Z')
  if (!Number.isFinite(day.getTime())) return ['Undated']
  const quarter = Math.floor(day.getUTCMonth() / 3) + 1
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7))
  return [deadline.slice(0, 4), `Q${quarter}`, deadline.slice(0, 7), `Week of ${day.toISOString().slice(0, 10)}`]
}

function PlanPeriods({ goals, renderGoal, annotations, saveAnnotation, depth = 0, parent = [] }) {
  const groups = new Map()
  for (const goal of goals) {
    const period = periods(goal)[depth]
    if (!groups.has(period)) groups.set(period, [])
    groups.get(period).push(goal)
  }
  return [...groups].sort(([a], [b]) => String(a).localeCompare(String(b))).map(([label, entries]) => {
    if (!label) return <Fragment key="goals">{entries.filter(goal => !goal.placeholder).map(renderGoal)}</Fragment>
    const path = [...parent, label]
    const key = path.join('/')
    return <details className="v2-period" key={label} open={depth === 0}>
      <summary>{annotations[key]?.title || label}{annotations[key]?.title && <small> · {label}</small>}</summary>
      <PeriodEditor key={key} annotation={annotations[key]} onSave={value => saveAnnotation(key, value)} />
      <PlanPeriods goals={entries} renderGoal={renderGoal} annotations={annotations} saveAnnotation={saveAnnotation} depth={depth + 1} parent={path} />
    </details>
  })
}

function PeriodEditor({ annotation, onSave }) {
  const [status, setStatus] = useState('')
  return <details className="v2-chooser">
    <summary>Edit period plan</summary>
    <form className="v2-period-form" onSubmit={async event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      setStatus('Saving…')
      try {
        const result = await onSave({ title: fields.get('title').trim(), notes: fields.get('notes').trim() })
        setStatus(result.synced ? 'Saved' : 'Saved on this device. Sync unavailable.')
      } catch {
        setStatus('Could not confirm sync.')
      }
    }}>
      <label>Title <input name="title" defaultValue={annotation?.title} maxLength={100}/></label>
      <label>Plan notes <textarea name="notes" defaultValue={annotation?.notes} rows={3} maxLength={4000}/></label>
      <button className="v2-primary">Save period</button> <small role="status">{status}</small>
    </form>
  </details>
}

export default function PlansPage() {
  const { user } = useOSSlice('auth')
  const { planPeriods = {} } = useSettings()
  const [date, setDate] = useState('')
  const [form, setForm] = useState(null)
  const { goals = [], loading, error, addGoal, updateGoal } = useOSSlice('goals')
  const { tasks = [] } = useOSSlice('tasks')
  const { list: milestones } = useMilestones()
  const rollups = goalRollups(goals, milestones, tasks)
  const active = goals.filter(g => !['completed','cancelled','failed'].includes(g.status))
  const savedPeriods = Object.keys(planPeriods).map(key => ({ periodPath: key.split('/'), placeholder: true }))
  const entries = [...active, ...savedPeriods, ...(date ? [{ deadline: date, placeholder: true }] : [])]
  const saveAnnotation = (key, value) => saveSettings({
    planPeriods: { ...getSettings().planPeriods, [key]: value },
  }, user?.id)
  return <div className="v2-page"><header className="v2-page-head"><h1>Plans</h1></header><label>Open a planning date <input type="date" value={date} onChange={event => setDate(event.target.value)} /></label><div className="v2-row"><h2>Active goals</h2><div className="v2-row"><button className="v2-primary" onClick={() => setForm({})}>New goal</button><Link href="/goals">Manage →</Link></div></div>{loading ? <p>Loading plans…</p> : error ? <p role="alert">{error}</p> : entries.length ? <PlanPeriods goals={entries} annotations={planPeriods} saveAnnotation={saveAnnotation} renderGoal={g => { const { done, total } = rollups.get(g.id); return <div className="v2-plan" key={g.id}><span className="v2-eyebrow">{g.type?.replaceAll('_',' ') || 'GOAL'}</span><h3>{g.title}</h3>{g.parent_goal_id && <Link href={`/goals/${g.parent_goal_id}`}>Parent: {goals.find(parent => parent.id === g.parent_goal_id)?.title || 'Goal'}</Link>}{g.description && <p>{g.description}</p>}<ParentPicker key={g.parent_goal_id || 'root'} label="Change parent goal" record={g} parentKey="parent_goal_id" options={parentOptions(goals, g.id, 'parent_goal_id')} onSave={async parent => {
      const result = await updateGoal(g.id, { parent_goal_id: parent })
      if (!result) throw new Error('Could not save parent goal.')
    }} /><ol className="v2-milestones">{milestonesOf(g.id, milestones).map(milestone => <li key={milestone.id} data-complete={Boolean(milestone.done_at)}><span className="v2-milestone-dot" aria-hidden="true"/><span>{milestone.title}</span><small>{milestone.done_at ? 'Complete' : milestone.due_date?.slice(0, 10)}</small></li>)}</ol><progress aria-label={`Progress for ${g.title}`} max={100} value={total ? Math.round(100 * done / total) : progressOf(g, milestones, tasks)} /><small>{total ? `${done} of ${total} tasks and milestones complete across this goal and its descendants` : 'No linked work yet'}</small><div className="v2-row"><button className="v2-link-button" onClick={() => setForm(g)}>Edit</button><Link href={`/goals/${g.id}`}>Open details →</Link></div></div> }} /> : <div className="v2-empty">No active goals yet. <Link href="/goals">Create a goal</Link> to get started.</div>}<details className="v2-section v2-details"><summary>Planning tools</summary><p>Use the existing goals view to edit milestones, dates and associations.</p><Link href="/goals">Open goals →</Link></details>{form && <MissionForm key={form.id || 'new'} open goal={form.id ? form : undefined} extras={goals.length === 0 || 'why' in goals[0]} onClose={() => setForm(null)} onSave={async payload => {
    if (form.id) { const data = await updateGoal(form.id, payload); return data ? { data } : { error: { message: 'Could not save goal' } } }
    let result = await addGoal(payload)
    if (result?.error && 'why' in payload && /why|cover|column/i.test(result.error.message || '')) { const basics = { ...payload }; delete basics.why; delete basics.cover; result = await addGoal(basics) }
    return result
  }}/>}</div>
}
