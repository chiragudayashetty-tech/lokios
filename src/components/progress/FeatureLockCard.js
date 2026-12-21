'use client'

import { useState, useEffect, useMemo } from 'react'
import { Plus, Trash2, Wrench } from 'lucide-react'
import { calculateLevel, xpForLevel } from '@/lib/utils/xp'
import { pullFocusState, pushFocusState } from '@/lib/utils/focusSync'

/**
 * Escalating Feature Freeze milestones.
 * Bug fixes & refining current features are ALWAYS allowed.
 * Adding a BRAND-NEW feature to LokiOS unlocks only at these levels,
 * with increasing gaps so you stay locked in for months at a time.
 */
export const FEATURE_MILESTONES = [
  { slot: 1, level: 15, label: 'Feature #1' },
  { slot: 2, level: 23, label: 'Feature #2' },
  { slot: 3, level: 32, label: 'Feature #3' },
  { slot: 4, level: 42, label: 'Feature #4' },
  { slot: 5, level: 53, label: 'Feature #5' },
  { slot: 6, level: 65, label: 'Feature #6' },
]

const vaultKey = (uid) => `lokios_feature_vault_${uid || 'anon'}`

export default function FeatureLockCard({ userId, totalXp = 0 }) {
  const [ideas, setIdeas] = useState([])
  const [draft, setDraft] = useState('')

  useEffect(() => {
    try {
      const raw = localStorage.getItem(vaultKey(userId))
      setIdeas(raw ? JSON.parse(raw) : [])
    } catch {
      setIdeas([])
    }
    if (!userId) return
    let cancelled = false
    pullFocusState(userId).then((remote) => {
      if (cancelled || !remote || !Array.isArray(remote.feature_vault)) return
      if (remote.feature_vault.length === 0) return
      setIdeas(remote.feature_vault)
      try { localStorage.setItem(vaultKey(userId), JSON.stringify(remote.feature_vault)) } catch {}
    })
    return () => { cancelled = true }
  }, [userId])

  const persist = (updater) => {
    setIdeas((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      try { localStorage.setItem(vaultKey(userId), JSON.stringify(next)) } catch {}
      if (userId) pushFocusState(userId, { feature_vault: next })
      return next
    })
  }

  const addIdea = (e) => {
    e.preventDefault()
    const text = draft.trim()
    if (!text) return
    persist((prev) => [{ id: `idea_${Date.now()}`, text, at: new Date().toISOString() }, ...prev])
    setDraft('')
  }

  const removeIdea = (id) => persist((prev) => prev.filter((i) => i.id !== id))

  const safeXp = Number(totalXp) || 0

  const status = useMemo(() => {
    const level = calculateLevel(safeXp)
    const unlocked = FEATURE_MILESTONES.filter((m) => level >= m.level)
    const next = FEATURE_MILESTONES.find((m) => level < m.level) || null
    const prevLevelXp = unlocked.length ? xpForLevel(unlocked[unlocked.length - 1].level) : 0
    const nextLevelXp = next ? xpForLevel(next.level) : prevLevelXp
    const span = Math.max(1, nextLevelXp - prevLevelXp)
    const pct = next ? Math.max(3, Math.min(100, Math.round(((safeXp - prevLevelXp) / span) * 100))) : 100
    const xpLeft = next ? Math.max(0, nextLevelXp - safeXp) : 0
    return { level, unlocked, next, pct, xpLeft, nextLevelXp }
  }, [safeXp])

  return (
    <section className="opal-3d-card p-4 sm:p-5 mb-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div className="flex items-start gap-3">
          <div className="opal-gem shrink-0" style={{ width: 42, height: 42 }}>
            <img
              src="/images/trophy-emblem.jpg"
              alt="Feature gate emblem"
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#d6b97e]">
              Feature Freeze Gate · Lv. {status.level}
            </div>
            <h2 className="font-display font-bold text-base text-white">
              {status.next
                ? `Next new feature unlocks at Lv. ${status.next.level}`
                : 'All 6 feature milestones unlocked!'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
              <Wrench size={12} className="text-emerald-400" />
              Bug fixes &amp; refining existing tools are always allowed.
            </p>
          </div>
        </div>

        <span className="px-3 py-1.5 rounded-full text-xs font-mono font-bold bg-white/[0.06] border border-white/[0.12] text-white">
          {status.unlocked.length} / {FEATURE_MILESTONES.length} unlocked
        </span>
      </div>

      {/* Progress to next feature unlock */}
      {status.next && (
        <div className="mb-4">
          <div className="opal-xp-track">
            <div className="opal-xp-fill" style={{ width: `${status.pct}%` }} />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mt-1.5">
            <span>{safeXp.toLocaleString()} / {status.nextLevelXp.toLocaleString()} XP</span>
            <span className="text-[#d6b97e]">{status.xpLeft.toLocaleString()} XP left</span>
          </div>
        </div>
      )}

      {/* Escalating milestones row */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 mb-4">
        {FEATURE_MILESTONES.map((m) => {
          const done = status.level >= m.level
          const isNext = status.next?.slot === m.slot
          return (
            <div
              key={m.slot}
              className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-mono font-bold border ${
                done
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                  : isNext
                  ? 'bg-white/[0.12] border-[#d6b97e]/50 text-white'
                  : 'bg-white/[0.03] border-white/[0.08] text-slate-500'
              }`}
            >
              {done ? '✓ ' : ''}#{m.slot} · Lv.{m.level}
            </div>
          )
        })}
      </div>

      {/* Feature Idea Vault (park ideas, don't build yet) */}
      <div className="pt-3 border-t border-white/[0.08]">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
          Idea Vault — park ideas here until unlocked
        </div>
        <form onSubmit={addIdea} className="flex items-center gap-2 mb-2.5">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Park a future feature idea…"
            className="flex-1 bg-white/[0.05] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400/50"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="opal-tap px-3 py-2 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-xs font-semibold text-white disabled:opacity-40 inline-flex items-center gap-1"
          >
            <Plus size={13} /> Park
          </button>
        </form>
        {ideas.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {ideas.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06] text-xs text-slate-300">
                <span className="truncate">{item.text}</span>
                <button
                  type="button"
                  onClick={() => removeIdea(item.id)}
                  className="text-slate-500 hover:text-rose-400 shrink-0"
                  aria-label="Remove idea"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
