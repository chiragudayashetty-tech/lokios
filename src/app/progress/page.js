'use client'
import Link from 'next/link'
import { useOSSlice } from '@/lib/context/OSContext'
export default function ProgressPage() {
  const { tasks = [] } = useOSSlice('tasks')
  const { profile } = useOSSlice('profile')
  const completed = tasks.filter(t => t.status === 'completed').length
  return <div className="v2-page"><header className="v2-page-head"><span className="v2-eyebrow">LOOKING BACK</span><h1>Progress</h1><p>Notice what you’ve made space for.</p></header><section className="v2-progress-card"><div><span className="v2-eyebrow">YOUR WORK</span><h2>{completed} completed {completed === 1 ? 'task' : 'tasks'}</h2><p>Based on your existing task history.</p><small>{profile?.total_xp || 0} XP earned</small></div></section><details className="v2-section v2-details"><summary>Explore your history</summary><div className="v2-work-links"><Link href="/xp">XP history →</Link><Link href="/achievements">Achievements →</Link><Link href="/weekly-review">Weekly review →</Link><Link href="/report">Reports →</Link></div></details></div>
}
