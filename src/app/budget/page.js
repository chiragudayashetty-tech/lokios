'use client'

import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, Trash2, ChevronDown, Pencil, Check } from 'lucide-react'
import BudgetModeSwitch from '@/components/budget/BudgetModeSwitch'
import SubscriptionsPanel from '@/components/budget/SubscriptionsPanel'
import SavingsPanel from '@/components/budget/SavingsPanel'
import { useOSSlice } from '@/lib/context/OSContext'
import { getLocalDateStr } from '@/lib/utils/dates'
import { hapticSuccess, hapticTap } from '@/lib/utils/celebrate'
import {
  BUDGET_CATEGORIES,
  getCategoryById,
  isExcludedFromDaily,
  fetchBudgetLogs,
  addBudgetExpense,
  deleteBudgetExpense,
  getLocalDailyBudget,
} from '@/lib/utils/budget'
import Tap from '@/components/ui/Tap'
import { saveSettings } from '@/lib/settings'
import { useSettings } from '@/lib/hooks/useSettings'

function Accordion({ id, openId, setOpenId, title, right, children }) {
  const isOpen = openId === id
  return (
    <div className="opal-3d-card overflow-hidden">
      <button
        type="button"
        onClick={() => { hapticTap(); setOpenId(isOpen ? null : id) }}
        className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left"
      >
        <span className="text-sm font-semibold text-[#f2ece4]">{title}</span>
        <span className="flex items-center gap-2">
          {right && <span className="text-xs font-mono text-[#838c87]">{right}</span>}
          <ChevronDown size={15} className={`text-[#838c87] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-white/[0.06]"
          >
            <div className="p-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function BudgetPage() {
  const { user } = useOSSlice('auth')
  const today = getLocalDateStr()
  const thisMonth = today.slice(0, 7)
  const { monthlyBills, dailyBudget } = useSettings()
  const [error, setError] = useState('')

  const [logs, setLogs] = useState([])
  const [dailyLimit, setDailyLimit] = useState(500)
  const [editingLimit, setEditingLimit] = useState(false)
  const [limitDraft, setLimitDraft] = useState('500')
  const [openId, setOpenId] = useState(null)

  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState(BUDGET_CATEGORIES[0]?.id || 'food')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!user?.id) return
    const lim = getLocalDailyBudget(user.id)
    setDailyLimit(lim)
    setLimitDraft(String(lim))
    fetchBudgetLogs(user.id).then((rows) => setLogs(rows || [])).catch(() => {})
  }, [user?.id, dailyBudget])

  const summary = useMemo(() => {
    const todayRows = logs.filter((l) => l.date === today && !isExcludedFromDaily(l))
    const monthRows = logs.filter((l) => String(l.date || '').slice(0, 7) === thisMonth)
    const todaySpend = todayRows.reduce((s, l) => s + (parseFloat(l.amount) || 0), 0)
    const monthSpend = monthRows.reduce((s, l) => s + (parseFloat(l.amount) || 0), 0)
    const remaining = dailyLimit - todaySpend
    const pct = dailyLimit > 0 ? Math.min(100, Math.round((todaySpend / dailyLimit) * 100)) : 0

    const byCat = {}
    for (const r of monthRows) {
      const cid = r.category || 'other'
      byCat[cid] = (byCat[cid] || 0) + (parseFloat(r.amount) || 0)
    }
    const categories = Object.entries(byCat).sort((a, b) => b[1] - a[1])
    return { todaySpend, monthSpend, remaining, pct, monthRows, categories }
  }, [logs, today, thisMonth, dailyLimit])

  const handleAdd = async (e) => {
    e.preventDefault()
    const num = parseFloat(amount)
    if (!user?.id || !num || num <= 0 || saving) return
    setSaving(true)
    try {
      const cat = getCategoryById(category)
      const res = await addBudgetExpense(user.id, {
        amount: num,
        category,
        description: note.trim(),
        date: today,
        exclude_from_daily: !!cat?.defaultExcludeDaily,
      })
      if (res && !res.error) {
        hapticSuccess()
        setAmount('')
        setNote('')
        const fresh = await fetchBudgetLogs(user.id)
        setLogs(fresh || [])
      }
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    if (!user?.id) return
    const { error: e } = await deleteBudgetExpense(user.id, id)
    setError(e ? `Not deleted: ${e.message}` : '')
    if (e) return
    setLogs((prev) => prev.filter((l) => l.id !== id))
    hapticTap()
  }

  const saveLimit = () => {
    const val = Math.max(50, Math.round(parseFloat(limitDraft) || 1000))
    setDailyLimit(val)
    saveSettings({ dailyBudget: val }, user?.id)
    setEditingLimit(false)
    hapticTap()
  }

  const over = summary.remaining < 0

  return (
    <>
      <div className="page-container" style={{ maxWidth: 660 }}>
        <BudgetModeSwitch />

        {/* Compact Hero Summary */}
        <section className="opal-3d-card opal-3d-card-accent p-5 mb-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#86c5a9]">Today&apos;s Spend</div>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="text-3xl font-bold text-[#f2ece4] tabular-nums">₹{Math.round(summary.todaySpend)}</span>
                {editingLimit ? (
                  <span className="inline-flex items-center gap-1">
                    <input
                      type="number"
                      value={limitDraft}
                      onChange={(e) => setLimitDraft(e.target.value)}
                      className="w-20 rounded-lg bg-black/40 border border-[#86c5a9]/50 px-2 py-0.5 text-xs text-white font-mono"
                    />
                    <button type="button" onClick={saveLimit} className="text-[#86c5a9]" aria-label="Save limit">
                      <Check size={14} />
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingLimit(true)}
                    className="inline-flex items-center gap-1 text-xs text-[#838c87] hover:text-[#f2ece4]"
                  >
                    / ₹{dailyLimit} <Pencil size={11} />
                  </button>
                )}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-[#838c87]">Month total</div>
              <div className="text-lg font-mono font-bold text-[#f2ece4] tabular-nums">₹{Math.round(summary.monthSpend)}</div>
            </div>
          </div>

          <div className="opal-xp-track">
            <div
              className={`opal-xp-fill ${over ? 'opal-xp-fill-orange' : ''}`}
              style={{ width: `${Math.max(2, summary.pct)}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] font-mono">
            <span className={over ? 'text-[#e69a5b]' : 'text-[#86c5a9]'}>
              {over ? `₹${Math.abs(Math.round(summary.remaining))} over limit` : `₹${Math.round(summary.remaining)} left today`}
            </span>
            <span className="text-[#838c87]">{summary.pct}%</span>
          </div>
        </section>

        {/* Fast Quick Add */}
        <form onSubmit={handleAdd} className="opal-3d-card p-3.5 mb-4 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount (₹)"
              className="rounded-xl bg-[#0d1112] border border-white/[0.1] px-3 py-2.5 text-sm text-[#f2ece4] font-mono placeholder:text-[#838c87] focus:outline-none focus:border-[#86c5a9]/60"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl bg-[#0d1112] border border-white/[0.1] px-3 py-2.5 text-sm text-[#f2ece4] focus:outline-none focus:border-[#86c5a9]/60"
            >
              {BUDGET_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.shortLabel}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Quick note (optional)"
              className="flex-1 rounded-xl bg-[#0d1112] border border-white/[0.1] px-3 py-2.5 text-sm text-[#f2ece4] placeholder:text-[#838c87] focus:outline-none focus:border-[#86c5a9]/60"
            />
            <Tap disabled={!amount || saving} className="opal-3d-btn shrink-0" onTap={(e) => e.target.form.requestSubmit()}>
              <Plus size={15} /> Add
            </Tap>
            <button type="submit" hidden />
          </div>
        </form>

        {error && <p role="alert" className="text-rose-400 text-sm mb-3">{error}</p>}

        {/* Short Collapsible Dropdowns */}
        <div className="space-y-2.5">
          <Accordion id="recent" openId={openId} setOpenId={setOpenId} title="Recent expenses" right={summary.monthRows.length}>
            {summary.monthRows.length === 0 ? (
              <div className="text-xs text-[#838c87]">No expenses logged this month.</div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {summary.monthRows.slice(0, 12).map((row) => (
                  <div key={row.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="text-[#f2ece4] font-medium truncate">{String(row.description || '').replace(/\s*\[[^\]]*\]/g, '') || getCategoryById(row.category)?.shortLabel || 'Expense'}</div>
                      <div className="text-[10px] text-[#838c87]">{row.date} · {getCategoryById(row.category)?.shortLabel || row.category}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-[#f2ece4]">₹{Math.round(parseFloat(row.amount) || 0)}</span>
                      <button type="button" onClick={() => handleDelete(row.id)} className="text-[#838c87] hover:text-[#e07a7a]" aria-label="Delete expense">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Accordion>

          <Accordion id="categories" openId={openId} setOpenId={setOpenId} title="By category" right={summary.categories.length}>
            {summary.categories.length === 0 ? (
              <div className="text-xs text-[#838c87]">No data yet.</div>
            ) : (
              <div className="space-y-2.5">
                {summary.categories.map(([cid, total]) => {
                  const pct = summary.monthSpend ? Math.round((total / summary.monthSpend) * 100) : 0
                  return (
                    <div key={cid} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-[#f2ece4]">{getCategoryById(cid)?.shortLabel || cid}</span>
                        <span className="font-mono text-[#b9beb9]">₹{Math.round(total)} ({pct}%)</span>
                      </div>
                      <div className="opal-xp-track">
                        <div className="opal-xp-fill" style={{ width: `${Math.max(3, pct)}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </Accordion>

          <Accordion id="subs" openId={openId} setOpenId={setOpenId} title="Subscriptions & savings">
            <div className="space-y-4">
              <SubscriptionsPanel userId={user?.id} scope="personal" billsLimit={monthlyBills} />
              <SavingsPanel userId={user?.id} />
            </div>
          </Accordion>
        </div>
      </div>
    </>
  )
}
