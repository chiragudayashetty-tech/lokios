'use client'

import Link from 'next/link'
import { useOSSlice } from '@/lib/context/OSContext'
import { calculateLevel, getRankForXp } from '@/lib/utils/xp'

export default function ProgressPage() {
  const { tasks = [], loading } = useOSSlice('tasks')
  const { profile } = useOSSlice('profile')
  const completed = tasks.filter(task => task.status === 'completed')
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - 6)
  cutoff.setHours(0, 0, 0, 0)
  const weekly = completed.filter(task => task.completed_at && new Date(task.completed_at) >= cutoff)
  const xp = profile?.total_xp || 0
  return <div className="v2-page">
    <header className="v2-page-head"><h1>Progress</h1></header>
    <section className="v2-progress-card"><div>
      {profile && <><h2>Level {calculateLevel(xp)} · {getRankForXp(xp).name}</h2><p>{xp.toLocaleString()} total XP</p></>}
      {!loading && <p>{completed.length} completed {completed.length === 1 ? 'task' : 'tasks'}</p>}
    </div></section>
    <section className="v2-section">
      <h2>Last 7 days</h2>
      <p>{loading ? 'Loading tasks…' : `${weekly.length} tasks completed`}</p>
      <Link href="/weekly-review">Weekly review</Link>
    </section>
    <details className="v2-section v2-details"><summary>Character and achievements</summary>
      <div className="v2-work-links"><Link href="/profile">Character</Link><Link href="/achievements">Achievements</Link><Link href="/xp">XP history</Link><Link href="/report">Reports</Link></div>
    </details>
  </div>
}
