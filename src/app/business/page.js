'use client'

import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, Trash2, ChevronDown } from 'lucide-react'
import BudgetModeSwitch from '@/components/budget/BudgetModeSwitch'
import SubscriptionsPanel from '@/components/budget/SubscriptionsPanel'
import { useOSSlice } from '@/lib/context/OSContext'
import Tap from '@/components/ui/Tap'
import { getLocalDateStr } from '@/lib/utils/dates'
import { hapticSuccess, hapticTap } from '@/lib/utils/celebrate'
import {
  BIZ_CATEGORIES,
  bizCategory,
  fetchBusinessExpenses,
  addBusinessExpense,
  deleteBusinessExpense,
  monthSummary,
  monthKey,
  monthLabel,
} from '@/lib/utils/businessExpenses'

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
          {right !== undefined && <span className="text-xs font-mono text-[#838c87]">{right}</span>}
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

export default function BusinessPage() {
  const { user } = useOSSlice('auth')
  const today = getLocalDateStr()
  const thisMonth = monthKey()

  const [rows, setRows] = useState([])
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState(null)
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState(BIZ_CATEGORIES[0]?.id || 'other')
  const [vendor, setVendor] = useState('')
  const [saving, setSaving] = useState(false)

  const reload = async () => {
    if (!user?.id) return
    const res = await fetchBusinessExpenses(user.id)
    setError(res.error ? `Could not load: ${res.error.message}` : '')
    if (!res.error) setRows(res.rows)
  }

  useEffect(() => {
    if (!user?.id) return
    let active = true
    fetchBusinessExpenses(user.id).then((res) => {
      if (!active) return
      setError(res.error ? `Could not load: ${res.error.message}` : '')
      if (!res.error) setRows(res.rows)
    }).catch(() => {})
    return () => { active = false }
  }, [user])

  const summary = useMemo(() => monthSummary(rows, thisMonth), [rows, thisMonth])

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!user?.id || !amount || saving) return
    setSaving(true)
    try {
      const res = await addBusinessExpense(user.id, {
        amount,
        category,
        vendor,
        date: today,
      })
      setError(res.error ? `Not saved: ${res.error.message}` : '')
      if (!res.error) {
        hapticSuccess()
        setAmount('')
        setVendor('')
        await reload()
      }
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    if (!user?.id) return
    const { error: e } = await deleteBusinessExpense(user.id, id)
    setError(e ? `Not deleted: ${e.message}` : '')
    if (e) return
    setRows((prev) => prev.filter((r) => r.id !== id))
    hapticTap()
  }

  return (
    <>
      <div className="page-container" style={{ maxWidth: 660 }}>
        <BudgetModeSwitch />

        <section className="opal-3d-card opal-3d-card-accent p-5 mb-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#86c5a9]">
              Business · {monthLabel(thisMonth)}
            </div>
            <div className="text-3xl font-bold text-[#f2ece4] tabular-nums mt-0.5">
              ₹{Math.round(summary.total).toLocaleString('en-IN')}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-[#838c87]">Entries</div>
            <div className="text-lg font-mono font-bold text-[#f2ece4]">{summary.count}</div>
          </div>
        </section>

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
              {BIZ_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="Vendor / note (optional)"
              className="flex-1 rounded-xl bg-[#0d1112] border border-white/[0.1] px-3 py-2.5 text-sm text-[#f2ece4] placeholder:text-[#838c87] focus:outline-none focus:border-[#86c5a9]/60"
            />
            <Tap disabled={!amount || saving} className="opal-3d-btn shrink-0" onTap={(e) => e.target.form.requestSubmit()}>
              <Plus size={15} /> Add
            </Tap>
            <button type="submit" hidden />
          </div>
        </form>

        {error && <p role="alert" className="text-rose-400 text-sm mb-3">{error}</p>}

        <div className="space-y-2.5">
          <Accordion id="entries" openId={openId} setOpenId={setOpenId} title="Recent expenses" right={summary.rows.length}>
            {summary.rows.length === 0 ? (
              <div className="text-xs text-[#838c87]">No business expenses this month.</div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {summary.rows.slice(0, 15).map((r) => (
                  <div key={r.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="text-[#f2ece4] font-medium truncate">{r.vendor || r.description || bizCategory(r.category).label}</div>
                      <div className="text-[10px] text-[#838c87]">{r.date} · {bizCategory(r.category).label}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-[#f2ece4]">₹{Math.round(Number(r.amount) || 0)}</span>
                      <button type="button" onClick={() => handleDelete(r.id)} className="text-[#838c87] hover:text-[#e07a7a]" aria-label="Delete expense">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Accordion>

          <Accordion id="cats" openId={openId} setOpenId={setOpenId} title="By category" right={summary.byCategory.length}>
            {summary.byCategory.length === 0 ? (
              <div className="text-xs text-[#838c87]">No data yet.</div>
            ) : (
              <div className="space-y-2.5">
                {summary.byCategory.map((c) => {
                  const pct = summary.total ? Math.round((c.amount / summary.total) * 100) : 0
                  return (
                    <div key={c.id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-[#f2ece4]">{c.label}</span>
                        <span className="font-mono text-[#b9beb9]">₹{Math.round(c.amount)} ({pct}%)</span>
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

          <Accordion id="bizsubs" openId={openId} setOpenId={setOpenId} title="Recurring subscriptions">
            <SubscriptionsPanel userId={user?.id} scope="business" onLogged={reload} />
          </Accordion>
        </div>
      </div>
    </>
  )
}
