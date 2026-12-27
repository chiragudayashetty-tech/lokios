'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Palette, Tag, Plus, Trash2, Wallet, LayoutGrid, Zap, ChevronRight } from 'lucide-react'
import DataSection from '@/components/settings/DataSection'
import { useOSSlice } from '@/lib/context/OSContext'
import { useSettings } from '@/lib/hooks/useSettings'
import { ACCENT_THEMES, SURFACE_STYLES, saveSettings } from '@/lib/settings'
import { fetchMoneyExtras, createCustomCategory, deleteCustomCategory } from '@/lib/utils/accounts'

const WIDGET_LIST = [
  { key: 'weekRings', label: '7-day spend rings' },
  { key: 'paceBar', label: 'Monthly pace bar' },
  { key: 'insights', label: 'Smart weekly insights' },
  { key: 'accountsStrip', label: 'Accounts & UPI strip' },
  { key: 'categoryMini', label: 'Top category bars' },
  { key: 'upcomingBills', label: 'Upcoming bills & EMIs' },
  { key: 'businessMini', label: 'Business spend snapshot' },
]

export default function SettingsPage() {
  const { user, signOut } = useOSSlice('auth')
  const s = useSettings()
  const [customCats, setCustomCats] = useState([])
  const [newCat, setNewCat] = useState({ label: '', color: '#22c55e', exclude_daily: false })
  const [catMsg, setCatMsg] = useState('')

  const update = (patch) => saveSettings(patch, user?.id)

  const loadCats = async () => {
    if (!user?.id) return
    const ex = await fetchMoneyExtras(user.id)
    setCustomCats(ex.customCats || [])
  }

  useEffect(() => {
    if (!user?.id) return
    let active = true
    fetchMoneyExtras(user.id).then((ex) => {
      if (active) setCustomCats(ex.customCats || [])
    }).catch(() => {})
    return () => { active = false }
  }, [user])

  const addCat = async (e) => {
    e.preventDefault()
    if (!user?.id || !newCat.label.trim()) return
    const { error } = await createCustomCategory(user.id, newCat)
    if (error) { setCatMsg(error.message); return }
    setNewCat({ label: '', color: '#22c55e', exclude_daily: false })
    setCatMsg('Custom category added.')
    loadCats()
  }

  const removeCat = async (id) => {
    await deleteCustomCategory(user.id, id)
    loadCats()
  }

  return (
    <div className="page-container space-y-5">
      <header>
        <h1 className="text-2xl font-extrabold text-white tracking-tight">Settings & Customization</h1>
        <p className="text-xs text-slate-400">Make LokiOS look, feel, and budget exactly how you want</p>
      </header>

      <Link href="/accounts?tab=automations" className="lm-card lm-card-accent flex items-center justify-between gap-3 no-underline">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl grid place-items-center shrink-0" style={{ background: 'color-mix(in srgb, var(--lm-accent) 18%, transparent)' }}>
            <Zap size={17} style={{ color: 'var(--lm-accent-soft)' }} />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate">Automations & Webhooks</div>
            <div className="text-xs text-slate-300 truncate">iPhone Back Tap, Razorpay revenue & SMS alerts</div>
          </div>
        </div>
        <ChevronRight size={17} className="text-slate-400 shrink-0" />
      </Link>

      {/* Appearance */}
      <section className="lm-card space-y-4">
        <div className="flex items-center gap-2">
          <Palette size={16} style={{ color: 'var(--lm-accent-soft)' }} />
          <h2 className="text-sm font-bold text-white">Appearance</h2>
        </div>
        <div>
          <div className="text-xs text-zinc-400 mb-2">Accent Color</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {ACCENT_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => update({ accentTheme: t.id })}
                className={`p-3 rounded-2xl border flex items-center gap-2.5 text-xs font-semibold cursor-pointer ${
                  s.accentTheme === t.id ? 'border-white/40 bg-white/[0.08] text-white' : 'border-white/[0.08] bg-white/[0.02] text-zinc-400'
                }`}
              >
                <span className="w-4 h-4 rounded-full shrink-0" style={{ background: t.primary }} />
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <div className="text-xs text-zinc-400 mb-2">Surface Style</div>
            <div className="flex flex-wrap gap-1.5">
              {SURFACE_STYLES.map((st) => (
                <button key={st.id} type="button" onClick={() => update({ surfaceStyle: st.id })} className={`lm-chip ${s.surfaceStyle === st.id ? 'is-active' : ''}`}>
                  {st.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs text-zinc-400 mb-2">Density</div>
            <div className="flex gap-1.5">
              {['cozy', 'compact'].map((d) => (
                <button key={d} type="button" onClick={() => update({ density: d })} className={`lm-chip capitalize ${s.density === d ? 'is-active' : ''}`}>
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Budget Targets */}
      <section className="lm-card space-y-3">
        <div className="flex items-center gap-2">
          <Wallet size={16} style={{ color: 'var(--lm-accent-soft)' }} />
          <h2 className="text-sm font-bold text-white">Budgets & Currency</h2>
        </div>
        <div className="grid sm:grid-cols-2 gap-2.5">
          <label className="text-[11px] text-zinc-400 space-y-1">
            <span>Daily spending limit ({s.currency})</span>
            <input className="lm-input num" type="number" value={s.dailyBudget} onChange={(e) => update({ dailyBudget: Math.max(50, Number(e.target.value) || 1000) })} />
          </label>
          <label className="text-[11px] text-zinc-400 space-y-1">
            <span>Monthly budget ({s.currency})</span>
            <input className="lm-input num" type="number" value={s.monthlyBudget} onChange={(e) => update({ monthlyBudget: Math.max(500, Number(e.target.value) || 30000) })} />
          </label>
          <label className="text-[11px] text-zinc-400 space-y-1">
            <span>Monthly bills & subs limit ({s.currency})</span>
            <input className="lm-input num" type="number" value={s.monthlyBills} onChange={(e) => update({ monthlyBills: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
          <label className="text-[11px] text-zinc-400 space-y-1">
            <span>Currency symbol</span>
            <input className="lm-input" maxLength={3} value={s.currency} onChange={(e) => update({ currency: e.target.value || '₹' })} />
          </label>
        </div>
      </section>

      {/* Widget Visibility */}
      <section className="lm-card space-y-2.5">
        <div className="flex items-center gap-2 mb-1">
          <LayoutGrid size={16} style={{ color: 'var(--lm-accent-soft)' }} />
          <h2 className="text-sm font-bold text-white">Today Screen Widgets</h2>
        </div>
        {WIDGET_LIST.map((w) => {
          const on = (s.dashboardWidgets || {})[w.key] !== false
          return (
            <div key={w.key} className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06]">
              <span className="text-xs text-zinc-200">{w.label}</span>
              <button type="button" onClick={() => update({ dashboardWidgets: { [w.key]: !on } })} className={`settings-toggle ${on ? 'is-on' : ''}`} aria-pressed={on}><span /></button>
            </div>
          )
        })}
      </section>

      {/* Custom Categories */}
      <section className="lm-card space-y-3">
        <div className="flex items-center gap-2">
          <Tag size={16} style={{ color: 'var(--lm-accent-soft)' }} />
          <h2 className="text-sm font-bold text-white">Custom Categories</h2>
        </div>
        <form onSubmit={addCat} className="flex flex-wrap gap-2">
          <input className="lm-input flex-1 min-w-[160px]" placeholder="e.g. Pets, Gifts, Ayyapa, Freelance" value={newCat.label} onChange={(e) => setNewCat((c) => ({ ...c, label: e.target.value }))} />
          <input className="lm-input w-14 p-1" type="color" value={newCat.color} onChange={(e) => setNewCat((c) => ({ ...c, color: e.target.value }))} />
          <button type="submit" className="lm-btn-primary"><Plus size={14} /> Add</button>
        </form>
        <label className="flex items-center gap-2 text-xs text-zinc-400">
          <input type="checkbox" checked={newCat.exclude_daily} onChange={(e) => setNewCat((c) => ({ ...c, exclude_daily: e.target.checked }))} />
          Exclude from daily allowance by default
        </label>
        {catMsg && <p className="text-xs text-emerald-400">{catMsg}</p>}
        {customCats.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {customCats.map((c) => (
              <span key={c.id} className="lm-chip">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />
                {c.label}
                <button type="button" onClick={() => removeCat(c.id)} className="text-zinc-400 hover:text-rose-400 bg-transparent border-0 cursor-pointer ml-1" aria-label={`Delete ${c.label}`}>
                  <Trash2 size={11} />
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      <DataSection user={user} />

      <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
        <button type="button" className="lm-btn-ghost text-rose-400" onClick={() => confirm('Sign out of LokiOS?') && signOut()}>
          Sign out of LokiOS
        </button>
        <span className="text-[11px] text-slate-500 font-mono">
          Build {(process.env.NEXT_PUBLIC_BUILD_ID || 'dev').slice(0, 7)}
        </span>
      </div>
    </div>
  )
}
