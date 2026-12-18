'use client'

import { useOSSlice } from '@/lib/context/OSContext'
import { preferences, estimateEffort, durationCohort } from '@/lib/intelligence/engine.mjs'

export default function IntelligenceSection({ s, update }) {
  const { tasks = [] } = useOSSlice('tasks')
  const settings = { ...preferences, ...s.intelligence }
  const change = (key, value) => update({ intelligence: { ...s.intelligence, [key]: value } })
  const candidates = tasks.filter(task => task.status !== 'completed' && !task.estimate_minutes)
    .map(task => ({ task, estimate: estimateEffort(task, tasks, settings) }))
    .filter(({ estimate }) => estimate.minutes !== null)
  const learned = [...new Map(candidates.map(candidate => [durationCohort(candidate.task), candidate])).values()].slice(0, 10)
  function correctDuration(key, minutes) {
    const corrections = { ...settings.durationCorrections }
    if (minutes > 0) corrections[key] = minutes
    else delete corrections[key]
    change('durationCorrections', corrections)
  }
  return <details className="v2-details">
    <summary>Planning preferences</summary>
    <p>Suggestions use deadlines, active goals and recorded task durations. You can choose your own priorities on Today.</p>
    <div className="v2-chooser">
      <label><input type="checkbox" checked={settings.automatic} onChange={event => change('automatic', event.target.checked)} /> Suggest goal-based priorities</label>
      <label><input type="checkbox" checked={settings.learnDurations} onChange={event => change('learnDurations', event.target.checked)} /> Estimate unplanned effort from recorded durations</label>
    </div>
    {[
      ['deadlineWeight', 'Deadline weight', 10],
      ['goalWeight', 'Active goal weight', 10],
      ['capacityMinutes', 'Available minutes for suggestions (0 leaves capacity unset)', 1440],
      ['bufferPercent', 'Buffer percentage', 90],
    ].map(([key, label, max]) => <label key={key} className="v2-row">
      {label}
      <input type="number" min={0} max={max} value={settings[key]} onChange={event => change(key, Math.max(0, Math.min(max, Number(event.target.value))))} />
    </label>)}
    <label>Earliest suggested work <input type="time" value={settings.workStart || ''} onChange={event => change('workStart', event.target.value)}/></label>
    <label>Latest suggested work <input type="time" value={settings.workEnd || ''} onChange={event => change('workEnd', event.target.value)}/></label>
    <details className="v2-chooser"><summary>Learned duration estimates</summary>
      {learned.length ? <ul>{learned.map(({ task, estimate }) => <li key={durationCohort(task)}>
        {task.category} · {task.difficulty}: {estimate.minutes} min ({estimate.confidence} confidence, {estimate.count} records).
        Source: {estimate.source}. Latest record: {estimate.updatedAt?.slice(0, 10) || 'unknown'}.
        <form className="v2-period-form" onSubmit={event => {
          event.preventDefault()
          correctDuration(durationCohort(task), Number(new FormData(event.currentTarget).get('minutes')))
        }}>
          <label>Override minutes (blank clears) <input name="minutes" type="number" min="1" max="1440" defaultValue={settings.durationCorrections?.[durationCohort(task)] || ''}/></label>
          <button className="v2-link-button">Save correction</button>
        </form>
      </li>)}</ul> : <p>No sufficiently supported estimates.</p>}
      <p>Set a task estimate in <a href="/tasks">Tasks</a> to override its learned duration.</p>
    </details>
    <button type="button" className="v2-link-button" onClick={() => update({ intelligence: {} })}>Reset planning preferences</button>
  </details>
}
