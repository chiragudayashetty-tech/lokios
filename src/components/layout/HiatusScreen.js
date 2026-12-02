'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Wallet, Building2 } from 'lucide-react'
import { useOSSlice } from '@/lib/context/OSContext'
import WinterLoader from '@/components/ui/WinterLoader'
import { calculateLevel } from '@/lib/utils/xp'
import { HIATUS_UNTIL } from '@/lib/utils/restart'
import styles from './HiatusScreen.module.css'

const pad = (n) => String(n).padStart(2, '0')

/** Replaces the whole app during the hiatus: page content is never mounted behind the fog. */
export default function HiatusScreen() {
  const { profile } = useOSSlice('profile')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const until = new Date(`${HIATUS_UNTIL}T00:00:00`)
  const left = Math.max(0, Math.floor((until - now) / 1000))
  const parts = [
    ['days', Math.floor(left / 86400)],
    ['hours', pad(Math.floor(left / 3600) % 24)],
    ['min', pad(Math.floor(left / 60) % 60)],
    ['sec', pad(left % 60)],
  ]

  return (
    <div className={styles.screen}>
      <div className={styles.ghost} aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => <span key={i} />)}
      </div>
      <div className={styles.fog} aria-hidden="true" />
      <div className={`${styles.fog} ${styles.fogBack}`} aria-hidden="true" />
      <main className={styles.content}>
        <WinterLoader fullscreen label="On hiatus" />
        <div className={styles.details}>
          <div className={styles.count} role="timer" aria-label={`Back on ${until.toDateString()}`}>
            {parts.map(([label, value]) => <div key={label}><b>{value}</b><small>{label}</small></div>)}
          </div>
          <p>Back {until.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}. Everything is paused. No penalties, nothing to catch up on.</p>
          <div className={styles.open}>
            <Link href="/budget" className="btn btn-secondary"><Wallet size={16} /> Budget</Link>
            <Link href="/business" className="btn btn-secondary"><Building2 size={16} /> Business</Link>
          </div>
          {profile && <span className={styles.level}>Level {calculateLevel(profile.total_xp || 0)}</span>}
        </div>
      </main>
    </div>
  )
}
