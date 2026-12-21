'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Flame } from 'lucide-react'
import { calculateLevel, xpToNextLevel } from '@/lib/utils/xp'

const signed = (n) => (n > 0 ? `+${n.toLocaleString()}` : n.toLocaleString())

export default function CharacterCapsuleHUD({ profile, dailyMomentum }) {
  const [cachedProfile, setCachedProfile] = useState(null)
  useEffect(() => {
    if (profile) return
    try {
      const raw = localStorage.getItem('lokios_cached_profile')
      if (raw) setCachedProfile(JSON.parse(raw))
    } catch {}
  }, [profile])

  const effectiveProfile = profile || cachedProfile
  const totalXp = effectiveProfile?.total_xp || 0
  const level = calculateLevel(totalXp)
  const xpProgress = xpToNextLevel(totalXp)
  const todayNet = dailyMomentum?.todayNet || 0
  const streak = effectiveProfile?.current_streak ?? effectiveProfile?.streak_days ?? 0

  const toNext = Math.max(0, xpProgress.required - xpProgress.current)
  const pct = Math.max(5, Math.min(100, Math.round(xpProgress.percentage)))

  return (
    <div className="flex justify-center w-full mb-4">
      <Link
        href="/xp"
        className="opal-hud"
        aria-label={`Level ${level}, ${toNext} XP to next level`}
      >
        {/* Minimal brushed titanium emblem */}
        <motion.div
          className="opal-gem"
          whileHover={{ scale: 1.06, rotate: 6 }}
          whileTap={{ scale: 0.92 }}
          transition={{ type: 'spring', stiffness: 420, damping: 18 }}
        >
          <img
            src="/images/trophy-emblem.jpg"
            alt="LokiOS emblem"
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </motion.div>

        {/* Level + glossy animated XP progress bar */}
        <div className="flex flex-col justify-center gap-1.5 flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display font-extrabold text-[13px] text-white leading-none tracking-tight">
              Lv. {level}
            </span>
            <span className="text-[10px] font-mono text-slate-300/80 whitespace-nowrap">
              {xpProgress.current.toLocaleString()} / {xpProgress.required.toLocaleString()} XP
            </span>
          </div>
          <div className="opal-xp-track">
            <motion.div
              className="opal-xp-fill"
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ type: 'spring', stiffness: 110, damping: 20 }}
            />
          </div>
        </div>

        {/* Streak chip */}
        <div className="flex items-center gap-1 shrink-0 px-2.5 py-1.5 rounded-full bg-white/[0.06] border border-white/[0.08]">
          <Flame size={13} style={{ color: streak > 0 ? 'var(--warning)' : 'var(--text-disabled)' }} />
          <span className="font-mono font-bold text-[11px] text-white leading-none">{streak}d</span>
        </div>

        {/* Today XP pill (compact on phone) */}
        <div
          className="hidden sm:flex items-center shrink-0 rounded-full px-2.5 py-1.5 text-[11px] font-bold font-mono whitespace-nowrap leading-none"
          style={{
            color: todayNet < 0 ? 'var(--danger)' : 'var(--success)',
            background: todayNet < 0 ? 'rgba(255,92,122,0.14)' : 'rgba(61,220,151,0.14)',
            border: `1px solid ${todayNet < 0 ? 'rgba(255,92,122,0.28)' : 'rgba(61,220,151,0.28)'}`,
          }}
        >
          {signed(todayNet)} XP
        </div>
      </Link>
    </div>
  )
}
