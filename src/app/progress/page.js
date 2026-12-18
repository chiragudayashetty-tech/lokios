'use client'

import Link from 'next/link'
import { useOSSlice } from '@/lib/context/OSContext'
import { summarizeWork } from '@/lib/intelligence/engine.mjs'
import { getLocalDateStr } from '@/lib/utils/dates'
import { calculateLevel, getRankForXp } from '@/lib/utils/xp'

export default function ProgressPage() {
  const { tasks = [], loading } = useOSSlice('tasks')
  const { profile } = useOSSlice('profile')
  const completed = tasks.filter(task => task.status === 'completed')
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - 6)
  cutoff.setHours(0, 0, 0, 0)
  const today = getLocalDateStr()
  const weekly = summarizeWork(tasks, getLocalDateStr(cutoff), today)
  const monthly = summarizeWork(tasks, today.slice(0, 7) + '-01', today)
  const xp = profile?.total_xp || 0
  return <div className="v2-page">
    <header className="v2-page-head"><h1>Progress</h1></header>
    <section className="v2-progress-card"><div>
      {profile && <><h2>Level {calculateLevel(xp)} · {getRankForXp(xp).name}</h2><p>{xp.toLocaleString()} total XP</p></>}
      {!loading && <p>{completed.length} completed {completed.length === 1 ? 'task' : 'tasks'}</p>}
    </div></section>
    <section className="v2-section">
      <h2>Last 7 days</h2>
      <p>{loading ? 'Loading tasks…' : `${weekly.completed.length} tasks completed`}</p>
      <Link href="/weekly-review">Weekly review</Link>
    </section>
    <details className="v2-section v2-details"><summary>Work reports</summary>
      {[['Last 7 days', weekly], ['This month', monthly]].map(([label, report]) => <section key={label}>
        <h3>{label}</h3><p>{report.completed.length} tasks completed</p>
        <p>{report.measured ? `Estimates differed by ${report.meanError} minutes on average across ${report.measured} measured tasks.` : 'No tasks with both an estimate and a recorded duration.'}</p>
      </section>)}
    </details>
    <details className="v2-section v2-details"><summary>Character and achievements</summary>
      <div className="v2-work-links"><Link href="/profile">Character</Link><Link href="/achievements">Achievements</Link><Link href="/xp">XP history</Link><Link href="/report">Reports</Link></div>
    </details>
  </div>
}
