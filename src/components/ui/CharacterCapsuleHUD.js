'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Flame } from 'lucide-react'
import { calculateLevel, xpToNextLevel } from '@/lib/utils/xp'

export function levelImageFor(level) {
  if (level >= 15) return '/images/levels/tier-4.jpg'
  if (level >= 10) return '/images/levels/tier-3.jpg'
  if (level >= 5) return '/images/levels/tier-2.jpg'
  return '/images/levels/tier-1.jpg'
}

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
  const totalXp = Math.max(0, Number(effectiveProfile?.total_xp) || 0)
  const level = calculateLevel(totalXp)
  const xpProgress = xpToNextLevel(totalXp)
  const streak = effectiveProfile?.current_streak ?? effectiveProfile?.streak_days ?? 0
  const todayNet = dailyMomentum?.todayNet || 0
  const pct = Math.max(3, Math.min(100, Math.round(xpProgress.percentage)))

  return (
    <div className="flex justify-center w-full mb-5">
      <Link href="/xp" className="opal-hud" aria-label={`Level ${level}, open progress`}>
        <div className="opal-gem">
          <img
            src={levelImageFor(level)}
            alt={`Level ${level}`}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </div>

        <div className="flex flex-col justify-center gap-1.5 flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[13px] text-white leading-none">Lv. {level}</span>
            <span className="text-[11px] text-zinc-400 tabular-nums whitespace-nowrap">
              {xpProgress.current.toLocaleString()} / {xpProgress.required.toLocaleString()} XP
            </span>
          </div>
          <div className="opal-xp-track">
            <motion.div
              className="opal-xp-fill"
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0 px-2.5 py-1 rounded-full bg-orange-500/10 border border-orange-400/20">
          <Flame size={13} color={streak > 0 ? '#fb923c' : '#52525b'} />
          <span className="text-[11px] font-semibold text-white tabular-nums">{streak}d</span>
        </div>

        {todayNet !== 0 && (
          <span
            className="hidden sm:inline text-[11px] font-semibold tabular-nums shrink-0"
            style={{ color: todayNet > 0 ? '#34d399' : '#f87171' }}
          >
            {todayNet > 0 ? `+${todayNet}` : todayNet} XP
          </span>
        )}
      </Link>
    </div>
  )
}
