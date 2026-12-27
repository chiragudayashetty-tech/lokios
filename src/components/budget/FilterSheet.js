'use client'

import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X, RotateCcw, ChevronDown, SlidersHorizontal } from 'lucide-react'
import { BUDGET_CATEGORIES } from '@/lib/utils/budget'
import { PAYMENT_MODE_LABELS } from '@/lib/utils/accounts'
import { useIsBrowser, useOverlayEffect } from '@/lib/hooks/useOverlay'

export default function FilterSheet({
  open,
  onClose,
  filters,
  onChange,
  onReset,
  monthsAvailable = [],
  customCats = [],
  showLedger = true,
  showDates = true,
  resultCount = null,
}) {
  const isBrowser = useIsBrowser()
  useOverlayEffect(open, onClose)

  const extraActiveCount = useMemo(() => {
    let n = 0
    if (showLedger && filters.ledger && filters.ledger !== 'all') n++
    if (showDates && (filters.dateFrom || filters.dateTo)) n++
    if (filters.minAmt || filters.maxAmt) n++
    if (filters.mode && filters.mode !== 'all') n++
    if (filters.categories?.length) n += filters.categories.length
    if (filters.scopeFlag && filters.scopeFlag !== 'all') n++
    return n
  }, [filters, showLedger, showDates])

  const [moreOpen, setMoreOpen] = useState(false)
  const expanded = moreOpen || extraActiveCount > 0

  const allCats = [
    ...BUDGET_CATEGORIES.filter((c) => c.id !== 'income' && c.id !== 'salary'),
    ...customCats.map((c) => ({ id: c.slug, shortLabel: c.label, color: c.color })),
  ]

  const toggleCat = (id) => {
    const cur = filters.categories || []
    onChange({ categories: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] })
  }

  if (!isBrowser) return null

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="lm-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Filters"
        >
          <motion.div
            className="lm-sheet lm-sheet-shell"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Header */}
            <div className="lm-sheet-head">
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={15} style={{ color: 'var(--lm-accent-soft)' }} />
                <h2 className="text-base font-bold text-white">Filters</h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setMoreOpen(false); onReset() }}
                  className="lm-btn-ghost py-1.5 px-2.5 text-xs"
                >
                  <RotateCcw size={12} /> Reset
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-8 h-8 rounded-full bg-white/[0.08] grid place-items-center text-slate-200 border-0 cursor-pointer"
                  aria-label="Close filters"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Scrollable Body — compact 2 controls + collapsible More */}
            <div className="lm-sheet-body space-y-3.5">
              {/* 1. Type */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Type</div>
                <div className="lm-seg w-full">
                  {[['all', 'All'], ['expense', 'Spent'], ['income', 'Received']].map(([v, l]) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => onChange({ txType: v })}
                      className={`lm-seg-btn flex-1 ${filters.txType === v ? 'is-active' : ''}`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Month + Sort */}
              <div className={`grid gap-2 ${monthsAvailable.length > 0 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {monthsAvailable.length > 0 && (
                  <label className="text-[11px] text-slate-400 space-y-1 min-w-0">
                    <span>Month</span>
                    <select className="lm-select" value={filters.month} onChange={(e) => onChange({ month: e.target.value })}>
                      <option value="all">All months</option>
                      {monthsAvailable.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </label>
                )}
                <label className="text-[11px] text-slate-400 space-y-1 min-w-0">
                  <span>Sort</span>
                  <select className="lm-select" value={filters.sortBy || 'date_desc'} onChange={(e) => onChange({ sortBy: e.target.value })}>
                    <option value="date_desc">Newest first</option>
                    <option value="date_asc">Oldest first</option>
                    <option value="amt_desc">Highest ₹</option>
                    <option value="amt_asc">Lowest ₹</option>
                  </select>
                </label>
              </div>

              {/* Collapsible More Filters Toggle */}
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.09] text-xs font-semibold text-slate-200 cursor-pointer"
                aria-expanded={expanded}
              >
                <span className="flex items-center gap-2">
                  More filters
                  {extraActiveCount > 0 && <span className="lm-badge lm-badge-accent">{extraActiveCount}</span>}
                </span>
                <ChevronDown size={15} className={`text-slate-400 transition-transform ${expanded ? 'rotate-180' : ''}`} />
              </button>

              {expanded && (
                <div className="space-y-3.5 pt-1">
                  {showLedger && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Ledger</div>
                      <div className="flex flex-wrap gap-1.5">
                        {[['all', 'Personal + Business'], ['personal', 'Personal'], ['business', 'Business']].map(([v, l]) => (
                          <button key={v} type="button" onClick={() => onChange({ ledger: v })} className={`lm-chip ${filters.ledger === v ? 'is-active' : ''}`}>{l}</button>
                        ))}
                      </div>
                    </div>
                  )}

                  {showDates && (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[11px] text-slate-400 space-y-1 min-w-0">
                        <span>From</span>
                        <input className="lm-input" type="date" value={filters.dateFrom || ''} onChange={(e) => onChange({ dateFrom: e.target.value })} />
                      </label>
                      <label className="text-[11px] text-slate-400 space-y-1 min-w-0">
                        <span>To</span>
                        <input className="lm-input" type="date" value={filters.dateTo || ''} onChange={(e) => onChange({ dateTo: e.target.value })} />
                      </label>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] text-slate-400 space-y-1 min-w-0">
                      <span>Min ₹</span>
                      <input className="lm-input num" type="number" inputMode="decimal" placeholder="0" value={filters.minAmt || ''} onChange={(e) => onChange({ minAmt: e.target.value })} />
                    </label>
                    <label className="text-[11px] text-slate-400 space-y-1 min-w-0">
                      <span>Max ₹</span>
                      <input className="lm-input num" type="number" inputMode="decimal" placeholder="Any" value={filters.maxAmt || ''} onChange={(e) => onChange({ maxAmt: e.target.value })} />
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Payment mode</div>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => onChange({ mode: 'all' })} className={`lm-chip ${filters.mode === 'all' ? 'is-active' : ''}`}>All</button>
                      {Object.entries(PAYMENT_MODE_LABELS).map(([k, v]) => (
                        <button key={k} type="button" onClick={() => onChange({ mode: k })} className={`lm-chip ${filters.mode === k ? 'is-active' : ''}`}>{v}</button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Categories</div>
                    <div className="flex flex-wrap gap-1.5">
                      {allCats.map((c) => (
                        <button key={c.id} type="button" onClick={() => toggleCat(c.id)} className={`lm-chip ${(filters.categories || []).includes(c.id) ? 'is-active' : ''}`}>
                          <span className="w-2 h-2 rounded-full" style={{ background: (filters.categories || []).includes(c.id) ? '#03150d' : c.color }} />
                          {c.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Budget scope</div>
                    <div className="flex flex-wrap gap-1.5">
                      {[['all', 'All entries'], ['daily', 'Daily limit only'], ['excluded', 'Bills & excluded']].map(([v, l]) => (
                        <button key={v} type="button" onClick={() => onChange({ scopeFlag: v })} className={`lm-chip ${filters.scopeFlag === v ? 'is-active' : ''}`}>{l}</button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Sticky Footer — ALWAYS visible above iPhone home indicator */}
            <div className="lm-sheet-foot">
              <button type="button" onClick={onClose} className="lm-btn-primary w-full py-3">
                {resultCount !== null ? `Show ${resultCount} ${resultCount === 1 ? 'entry' : 'entries'}` : 'Apply filters'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
