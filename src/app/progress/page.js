'use client'
import Link from 'next/link'
import { useOSSlice } from '@/lib/context/OSContext'
export default function ProgressPage() {
  const { tasks = [] } = useOSSlice('tasks')
  const { profile } = useOSSlice('profile')
  const completed = tasks.filter(t => t.status === 'completed').length
  return <div className="v2-page"><header className="v2-page-head"><h1>Progress</h1></header><section className="v2-progress-card"><div><h2>{completed} completed {completed === 1 ? 'task' : 'tasks'}</h2><small>{profile?.total_xp || 0} XP earned</small></div></section><details className="v2-section v2-details"><summary>Explore your history</summary><div className="v2-work-links"><Link href="/xp">XP history →</Link><Link href="/achievements">Achievements →</Link><Link href="/weekly-review">Weekly review →</Link><Link href="/report">Reports →</Link></div></details></div>
}
