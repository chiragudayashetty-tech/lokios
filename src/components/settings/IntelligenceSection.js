'use client'

import { preferences } from '@/lib/intelligence/engine.mjs'

export default function IntelligenceSection({ s, update }) {
  const settings = { ...preferences, ...s.intelligence }
  const change = (key, value) => update({ intelligence: { ...s.intelligence, [key]: value } })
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
    <button type="button" className="v2-link-button" onClick={() => update({ intelligence: {} })}>Reset planning preferences</button>
  </details>
}
