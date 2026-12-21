'use client'

import { useMemo, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Flame, Sparkles, Shield, Lock } from 'lucide-react'
import AppShell from '@/components/layout/AppShell'
import FeatureLockCard from '@/components/progress/FeatureLockCard'
import { levelImageFor } from '@/components/ui/CharacterCapsuleHUD'
import { useOSSlice } from '@/lib/context/OSContext'
import { calculateLevel, xpToNextLevel } from '@/lib/utils/xp'
import { getAppDateStr } from '@/lib/utils/appDate'
import { computeHabitProgression } from '@/lib/utils/focusRules'

const TIERS = [
  { id: 1, minLevel: 1, label: 'Lv. 1–4', img: '/images/levels/tier-1.jpg' },
  { id: 2, minLevel: 5, label: 'Lv. 5–9', img: '/images/levels/tier-2.jpg' },
  { id: 3, minLevel: 10, label: 'Lv. 10–14', img: '/images/levels/tier-3.jpg' },
  { id: 4, minLevel: 15, label: 'Lv. 15+', img: '/images/levels/tier-4.jpg' },
]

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
          <h1 className="page-title text-2xl sm:text-3xl">Progress</h1>
          <p className="page-subtitle mt-0.5">Every level unlocks new visual evolution.</p>
        </header>

        {/* Minimal Level Hero with Nano Banana Tier Artwork */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="opal-3d-card p-5 mb-4 flex flex-col sm:flex-row items-center gap-5"
        >
          <div className="w-32 h-32 rounded-2xl overflow-hidden border border-white/[0.1] bg-black shrink-0">
            <img
              src={levelImageFor(level)}
              alt={`Level ${level} evolution`}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>

          <div className="flex-1 w-full min-w-0 text-center sm:text-left">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">Current Level</div>
            <div className="text-4xl font-bold text-white leading-tight mt-0.5">Level {level}</div>
            <div className="text-xs text-zinc-400 tabular-nums mt-1 mb-3">
              {totalXp.toLocaleString()} XP total · {toNext.toLocaleString()} to Lv. {level + 1}
            </div>
            <div className="opal-xp-track" style={{ height: 7 }}>
              <motion.div
                className="opal-xp-fill"
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-zinc-500 tabular-nums mt-1.5">
              <span>{prog.current.toLocaleString()} / {prog.required.toLocaleString()} XP</span>
              <span>{pct}%</span>
            </div>
          </div>
        </motion.section>

        {/* 3 Minimal Stat Tiles */}
        <div className="grid grid-cols-3 gap-2.5 mb-4">
          <div className="opal-3d-card p-3.5 text-center">
            <Flame size={15} className="mx-auto mb-1 text-orange-400" />
            <div className="font-semibold text-lg text-white tabular-nums leading-none">{habitProg.streak}d</div>
            <div className="text-[10px] uppercase tracking-wider text-zinc-500 mt-1">Streak</div>
          </div>
          <div className="opal-3d-card p-3.5 text-center">
            <Sparkles size={15} className="mx-auto mb-1 text-emerald-400" />
            <div className="font-semibold text-lg text-white tabular-nums leading-none">
              {habitProg.activeCount}/{habitProg.unlockedSlots}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-zinc-500 mt-1">Habits</div>
          </div>
          <div className="opal-3d-card p-3.5 text-center">
            <Shield size={15} className="mx-auto mb-1 text-sky-400" />
            <div className="font-semibold text-lg text-white tabular-nums leading-none">{habitProg.shieldsAvailable}</div>
            <div className="text-[10px] uppercase tracking-wider text-zinc-500 mt-1">Shields</div>
          </div>
        </div>

        {/* 4 Nano Banana Level Artwork Milestones */}
        <section className="opal-3d-card p-4 mb-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-3">Level evolution</div>
          <div className="grid grid-cols-4 gap-2.5">
            {TIERS.map((tier) => {
              const unlocked = level >= tier.minLevel
              return (
                <div key={tier.id} className="flex flex-col items-center gap-1.5">
                  <div className={`relative w-full aspect-square rounded-xl overflow-hidden border ${unlocked ? 'border-sky-400/40' : 'border-white/[0.06]'}`}>
                    <img
                      src={tier.img}
                      alt={tier.label}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        filter: unlocked ? 'none' : 'grayscale(1) brightness(0.35)',
                      }}
                    />
                    {!unlocked && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <Lock size={14} className="text-zinc-400" />
                      </div>
                    )}
                  </div>
                  <span className={`text-[10px] font-medium tabular-nums ${unlocked ? 'text-sky-300' : 'text-zinc-600'}`}>
                    {tier.label}
                  </span>
                </div>
              )
            })}
          </div>
        </section>

        {/* Escalating Feature Freeze Gate + Idea Vault */}
        <FeatureLockCard userId={user?.id} totalXp={totalXp} />
      </div>
    </AppShell>
  )
}
