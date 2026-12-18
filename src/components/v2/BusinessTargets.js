'use client'

import { useState } from 'react'
import { useSettings } from '@/lib/hooks/useSettings'
import { getSettings, saveSettings } from '@/lib/settings'
import { projectTarget } from '@/lib/intelligence/engine.mjs'

export default function BusinessTargets({ userId, month, today }) {
  const { businessTargets = {} } = useSettings()
  const [status, setStatus] = useState('')
  const target = businessTargets[month]
  const [year, monthNumber] = month.split('-').map(Number)
  const end = Date.UTC(year, monthNumber, 1)
  const start = Math.max(Date.parse(today), Date.UTC(year, monthNumber - 1, 1))
  const daysLeft = Math.max(0, Math.round((end - start) / 86400000))
  const projection = target && projectTarget(target.goal, target.actual, daysLeft, target.minutesPerUnit)

  return <details className="v2-details">
    <summary>Beyond Tatva target · {month}</summary>
    {target && <div>
      <p>{target.metric}: {target.actual} of {target.goal} {target.unit}</p>
      <p>{projection.remaining} remaining{projection.requiredPerDay !== null && ` · ${projection.requiredPerDay.toFixed(1)} per day through month end`}{projection.workloadMinutes !== null && ` · ${Math.round(projection.workloadMinutes / 60 * 10) / 10} hours of estimated work`}</p>
      <small>Source: manually entered monthly totals</small>
    </div>}
    <details className="v2-chooser"><summary>{target ? 'Edit target' : 'Set a target'}</summary>
      <form key={month} className="v2-period-form" onSubmit={async event => {
        event.preventDefault()
        const fields = new FormData(event.currentTarget)
        const entry = {
          metric: fields.get('metric').trim(),
          unit: fields.get('unit').trim(),
          goal: Number(fields.get('goal')),
          actual: Number(fields.get('actual')),
          minutesPerUnit: Number(fields.get('minutes')),
        }
        if (!entry.metric || !entry.unit) return
        setStatus('Saving…')
        try {
          const result = await saveSettings({ businessTargets: { ...getSettings().businessTargets, [month]: entry } }, userId)
          setStatus(result.synced ? 'Saved' : 'Saved locally. Sync unavailable.')
        } catch {
          setStatus('Unable to confirm sync.')
        }
      }}>
        <label>Metric <input name="metric" required maxLength={80} defaultValue={target?.metric}/></label>
        <label>Unit <input name="unit" required maxLength={40} defaultValue={target?.unit}/></label>
        <label>Target <input name="goal" type="number" required min="0.01" step="any" defaultValue={target?.goal}/></label>
        <label>Actual so far <input name="actual" type="number" min="0" step="any" required defaultValue={target?.actual}/></label>
        <label>Minutes per remaining unit (optional) <input name="minutes" type="number" min="0" step="any" defaultValue={target?.minutesPerUnit}/></label>
        <button className="v2-primary">Save target</button><small role="status">{status}</small>
      </form>
    </details>
  </details>
}
