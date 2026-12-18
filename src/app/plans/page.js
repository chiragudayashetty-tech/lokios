'use client'
import Link from 'next/link'
import { Fragment, useState } from 'react'
import MissionForm from '@/components/goals/MissionForm'
import { useOSSlice } from '@/lib/context/OSContext'
import { useMilestones } from '@/lib/hooks/useMilestones'
import { deadlineOf, milestonesOf, progressOf } from '@/lib/utils/missions'

function periods(goal) {
  const deadline = deadlineOf(goal)?.slice(0, 10)
  if (!deadline) return ['Undated']
  const day = new Date(deadline + 'T12:00:00Z')
  if (!Number.isFinite(day.getTime())) return ['Undated']
  const quarter = Math.floor(day.getUTCMonth() / 3) + 1
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7))
  return [deadline.slice(0, 4), `Q${quarter}`, deadline.slice(0, 7), `Week of ${day.toISOString().slice(0, 10)}`]
}

function PlanPeriods({ goals, renderGoal, depth = 0 }) {
  const groups = new Map()
  for (const goal of goals) {
    const period = periods(goal)[depth]
    if (!groups.has(period)) groups.set(period, [])
    groups.get(period).push(goal)
  }
  return [...groups].sort(([a], [b]) => String(a).localeCompare(String(b))).map(([label, entries]) => (
    label ? <details className="v2-period" key={label} open={depth === 0}>
      <summary>{label}</summary>
      <PlanPeriods goals={entries} renderGoal={renderGoal} depth={depth + 1} />
    </details> : <Fragment key="goals">{entries.map(renderGoal)}</Fragment>
  ))
}

export default function PlansPage() {
  const [form, setForm] = useState(null)
  const { goals = [], loading, error, addGoal, updateGoal } = useOSSlice('goals')
  const { tasks = [] } = useOSSlice('tasks')
  const { list: milestones } = useMilestones()
  const active = goals.filter(g => !['completed','cancelled','failed'].includes(g.status))
  return <div className="v2-page"><header className="v2-page-head"><h1>Plans</h1></header><div className="v2-row"><h2>Active goals</h2><div className="v2-row"><button className="v2-primary" onClick={() => setForm({})}>New goal</button><Link href="/goals">Manage →</Link></div></div>{loading ? <p>Loading plans…</p> : error ? <p role="alert">{error}</p> : active.length ? <PlanPeriods goals={active} renderGoal={g => { const linked = tasks.filter(t => t.goal_id === g.id); const done = linked.filter(t => t.status === 'completed').length; return <div className="v2-plan" key={g.id}><span className="v2-eyebrow">{g.type?.replaceAll('_',' ') || 'GOAL'}</span><h3>{g.title}</h3>{g.description && <p>{g.description}</p>}<ol className="v2-milestones">{milestonesOf(g.id, milestones).map(milestone => <li key={milestone.id} data-complete={Boolean(milestone.done_at)}><span className="v2-milestone-dot" aria-hidden="true"/><span>{milestone.title}</span><small>{milestone.done_at ? 'Complete' : milestone.due_date?.slice(0, 10)}</small></li>)}</ol><progress aria-label={`Progress for ${g.title}`} max={100} value={progressOf(g, milestones, tasks)} /><small>{linked.length ? `${done} of ${linked.length} linked tasks complete` : 'No linked tasks yet'}</small><div className="v2-row"><button className="v2-link-button" onClick={() => setForm(g)}>Edit</button><Link href={`/goals/${g.id}`}>Open details →</Link></div></div> }} /> : <div className="v2-empty">No active goals yet. <Link href="/goals">Create a goal</Link> to get started.</div>}<details className="v2-section v2-details"><summary>Planning tools</summary><p>Use the existing goals view to edit milestones, dates and associations.</p><Link href="/goals">Open goals →</Link></details>{form && <MissionForm key={form.id || 'new'} open goal={form.id ? form : undefined} extras={goals.length === 0 || 'why' in goals[0]} onClose={() => setForm(null)} onSave={async payload => {
    if (form.id) { const data = await updateGoal(form.id, payload); return data ? { data } : { error: { message: 'Could not save goal' } } }
    let result = await addGoal(payload)
    if (result?.error && 'why' in payload && /why|cover|column/i.test(result.error.message || '')) { const basics = { ...payload }; delete basics.why; delete basics.cover; result = await addGoal(basics) }
    return result
  }}/>}</div>
}
