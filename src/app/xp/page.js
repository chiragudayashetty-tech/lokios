'use client'

import { useMemo, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Flame, Sparkles, Shield } from 'lucide-react'
import AppShell from '@/components/layout/AppShell'
import FeatureLockCard from '@/components/progress/FeatureLockCard'
import { useOSSlice } from '@/lib/context/OSContext'
import { calculateLevel, xpToNextLevel } from '@/lib/utils/xp'
import { getAppDateStr } from '@/lib/utils/appDate'
import { computeHabitProgression } from '@/lib/utils/focusRules'

export default function ProgressPage() {
  const { user } = useOSSlice('auth')
  const { profile } = useOSSlice('profile')
  const { habits = [], monthLogs = [] } = useOSSlice('habits')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const onChange = () => setTick((n) => n + 1)
    window.addEventListener('lokios:focus-rules-changed', onChange)
    return () => window.removeEventListener('lokios:focus-rules-changed', onChange)
  }, [])

  const totalXp = Math.max(0, Number(profile?.total_xp) || 0)
  const level = calculateLevel(totalXp)
  const prog = xpToNextLevel(totalXp)
  const toNext = Math.max(0, prog.required - prog.current)
  const pct = Math.max(3, Math.min(100, Math.round(prog.percentage)))
  const today = getAppDateStr()

  const habitProg = useMemo(
    () => computeHabitProgression(user?.id, habits, monthLogs, today),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user?.id, habits, monthLogs, today, tick]
  )

  return (
    <AppShell>
      <div className="page-container" style={{ maxWidth: 700 }}>
        <header className="mb-5">
          <h1 className="page-title">Progress</h1>
          <p className="page-subtitle">Level, streak &amp; unlocks. Clean and simple.</p>
        </header>

        {/* Minimal Level Hero Card */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
          className="opal-3d-card opal-3d-card-accent p-5 mb-4"
        >
          <div className="flex items-center gap-4 mb-4">
            <div className="opal-gem shrink-0" style={{ width: 58, height: 58, borderRadius: 16 }}>
              <img
                src="/images/trophy-emblem.jpg"
                alt="LokiOS emblem"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#d6b97e]">
                Current Level
              </div>
              <div className="font-display font-extrabold text-3xl text-white leading-tight">
                Level {level}
              </div>
              <div className="text-xs font-mono text-slate-300 mt-0.5">
                {totalXp.toLocaleString()} XP total · {toNext.toLocaleString()} to Lv. {level + 1}
              </div>
            </div>
          </div>

          <div className="opal-xp-track" style={{ height: 8 }}>
            <motion.div
              className="opal-xp-fill"
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ type: 'spring', stiffness: 100, damping: 20 }}
            />
          </div>
          <div className="flex justify-between text-[11px] font-mono text-slate-400 mt-1.5">
            <span>{prog.current.toLocaleString()} / {prog.required.toLocaleString()} XP</span>
            <span>{pct}%</span>
          </div>
        </motion.section>

        {/* 3 Minimal Stat Tiles */}
        <div className="grid grid-cols-3 gap-2.5 mb-4">
          <div className="opal-3d-card p-3.5 text-center">
            <Flame size={16} className="mx-auto mb-1 text-[#d6b97e]" />
            <div className="font-mono font-bold text-lg text-white leading-none">{habitProg.streak}d</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mt-1">Streak</div>
          </div>
          <div className="opal-3d-card p-3.5 text-center">
            <Sparkles size={16} className="mx-auto mb-1 text-emerald-400" />
            <div className="font-mono font-bold text-lg text-white leading-none">
              {habitProg.activeCount}/{habitProg.unlockedSlots}
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mt-1">Habit slots</div>
          </div>
          <div className="opal-3d-card p-3.5 text-center">
            <Shield size={16} className="mx-auto mb-1 text-sky-300" />
            <div className="font-mono font-bold text-lg text-white leading-none">{habitProg.shieldsAvailable}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mt-1">Shields</div>
          </div>
        </div>

        {/* Escalating Feature Freeze Gate + Idea Vault */}
        <FeatureLockCard userId={user?.id} totalXp={totalXp} />
      </div>
    </AppShell>
  )
}
