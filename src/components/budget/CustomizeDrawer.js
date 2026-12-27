'use client'

import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Palette, LayoutGrid, Sliders } from 'lucide-react'
import { ACCENT_THEMES, SURFACE_STYLES, saveSettings } from '@/lib/settings'
import { useIsBrowser, useOverlayEffect } from '@/lib/hooks/useOverlay'

const WIDGET_LIST = [
  { key: 'weekRings', label: '7-day spend rings' },
  { key: 'paceBar', label: 'Monthly budget pace bar' },
  { key: 'insights', label: 'Smart weekly insights' },
  { key: 'accountsStrip', label: 'Accounts & cards strip' },
  { key: 'categoryMini', label: 'Top category bars' },
  { key: 'upcomingBills', label: 'Upcoming bills & EMIs' },
  { key: 'businessMini', label: 'Business spend snapshot' },
]

export default function CustomizeDrawer({ open, onClose, settings, userId }) {
  const isBrowser = useIsBrowser()
  useOverlayEffect(open, onClose)
  const update = (patch) => saveSettings(patch, userId)
  const widgets = settings.dashboardWidgets || {}
  if (!isBrowser) return null

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="lm-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} role="dialog" aria-modal="true" aria-label="Customize LokiOS">
          <motion.div
            className="lm-sheet lm-sheet-shell"
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="lm-sheet-head">
              <div className="flex items-center gap-2">
                <Palette size={17} style={{ color: 'var(--lm-accent-soft)' }} />
                <h2 className="text-base font-bold text-white">Customize LokiOS</h2>
              </div>
              <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-white/[0.08] grid place-items-center text-slate-200 border-0 cursor-pointer" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="lm-sheet-body space-y-5">

            {/* Accent Color */}
            <div>
              <div className="text-xs font-semibold text-zinc-400 mb-2">Accent Color</div>
              <div className="grid grid-cols-3 gap-2">
                {ACCENT_THEMES.map((t) => {
                  const active = settings.accentTheme === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => update({ accentTheme: t.id })}
                      className={`p-2.5 rounded-2xl border flex items-center gap-2 text-xs font-semibold cursor-pointer transition-all ${
                        active ? 'border-white/40 bg-white/[0.08] text-white' : 'border-white/[0.08] bg-white/[0.02] text-zinc-400'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full shrink-0" style={{ background: t.primary }} />
                      {t.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Surface & Density */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs font-semibold text-zinc-400 mb-2">Surface</div>
                <div className="flex flex-col gap-1.5">
                  {SURFACE_STYLES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => update({ surfaceStyle: s.id })}
                      className={`px-3 py-2 rounded-xl border text-left text-xs font-semibold cursor-pointer ${
                        settings.surfaceStyle === s.id ? 'border-[var(--lm-accent)] text-white bg-white/[0.06]' : 'border-white/[0.08] text-zinc-400 bg-transparent'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-zinc-400 mb-2">Layout Density</div>
                <div className="flex flex-col gap-1.5">
                  {[{ id: 'cozy', label: 'Cozy' }, { id: 'compact', label: 'Compact' }].map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => update({ density: d.id })}
                      className={`px-3 py-2 rounded-xl border text-left text-xs font-semibold cursor-pointer ${
                        settings.density === d.id ? 'border-[var(--lm-accent)] text-white bg-white/[0.06]' : 'border-white/[0.08] text-zinc-400 bg-transparent'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Budget Targets */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400 mb-2">
                <Sliders size={13} /> Budget Targets
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] text-zinc-400 space-y-1">
                  <span>Daily Limit ({settings.currency})</span>
                  <input className="lm-input num" type="number" value={settings.dailyBudget} onChange={(e) => update({ dailyBudget: Math.max(50, Number(e.target.value) || 1000) })} />
                </label>
                <label className="text-[11px] text-zinc-400 space-y-1">
                  <span>Monthly Budget ({settings.currency})</span>
                  <input className="lm-input num" type="number" value={settings.monthlyBudget} onChange={(e) => update({ monthlyBudget: Math.max(500, Number(e.target.value) || 30000) })} />
                </label>
              </div>
            </div>

            {/* Widget Visibility */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400 mb-2">
                <LayoutGrid size={13} /> Today Screen Widgets
              </div>
              <div className="space-y-1.5">
                {WIDGET_LIST.map((w) => {
                  const on = widgets[w.key] !== false
                  return (
                    <div key={w.key} className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                      <span className="text-xs text-zinc-200">{w.label}</span>
                      <button
                        type="button"
                        onClick={() => update({ dashboardWidgets: { [w.key]: !on } })}
                        className={`settings-toggle ${on ? 'is-on' : ''}`}
                        aria-pressed={on}
                      >
                        <span />
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
