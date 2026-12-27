'use client'

import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, ChevronDown, Zap } from 'lucide-react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import BudgetModeSwitch from '@/components/budget/BudgetModeSwitch'
import SubscriptionsPanel from '@/components/budget/SubscriptionsPanel'
import { useOSSlice } from '@/lib/context/OSContext'
import { getLocalDateStr } from '@/lib/utils/dates'
import { fetchBudgetLogs } from '@/lib/utils/budget'
import { formatMoney } from '@/lib/utils/money'
import { hapticSuccess, hapticTap } from '@/lib/utils/celebrate'
import {
  BIZ_CATEGORIES, bizCategory, fetchBusinessExpenses,
  addBusinessExpense, deleteBusinessExpense, monthSummary, monthKey, monthLabel,
} from '@/lib/utils/businessExpenses'

function Accordion({ id, openId, setOpenId, title, right, children }) {
  const isOpen = openId === id
  return (
    <div className="lm-card p-0 overflow-hidden">
      <button type="button" onClick={() => { hapticTap(); setOpenId(isOpen ? null : id) }} className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left bg-transparent border-0 cursor-pointer">
        <span className="text-sm font-semibold text-white">{title}</span>
        <span className="flex items-center gap-2">
          {right !== undefined && <span className="text-xs text-slate-400 num">{right}</span>}
          <ChevronDown size={15} className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-white/[0.06]">
            <div className="p-3.5">{children}</div>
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
  const [revRows, setRevRows] = useState([])
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState('entries')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState(BIZ_CATEGORIES[0]?.id || 'software')
  const [vendor, setVendor] = useState('')
  const [saving, setSaving] = useState(false)

  const reload = async () => {
    if (!user?.id) return
    const [res, logs] = await Promise.all([fetchBusinessExpenses(user.id), fetchBudgetLogs(user.id)])
    setError(res.error ? `Could not load: ${res.error.message}` : '')
    if (!res.error) setRows(res.rows)
    setRevRows((logs || []).filter((r) => r.tx_type === 'income' && (r.source === 'razorpay_webhook' || (r.tags || []).includes('business'))))
  }

  useEffect(() => {
    if (!user?.id) return
    let active = true
    Promise.all([fetchBusinessExpenses(user.id), fetchBudgetLogs(user.id)]).then(([res, logs]) => {
      if (!active) return
      setError(res.error ? `Could not load: ${res.error.message}` : '')
      if (!res.error) setRows(res.rows)
      setRevRows((logs || []).filter((r) => r.tx_type === 'income' && (r.source === 'razorpay_webhook' || (r.tags || []).includes('business'))))
    }).catch(() => {})
    return () => { active = false }
  }, [user])

  const summary = useMemo(() => monthSummary(rows, thisMonth), [rows, thisMonth])
  const monthRevenue = useMemo(() => revRows.filter((r) => String(r.date || '').startsWith(thisMonth)).reduce((s, r) => s + (Number(r.amount) || 0), 0), [revRows, thisMonth])

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!user?.id || !amount || saving) return
    setSaving(true)
    try {
      const res = await addBusinessExpense(user.id, { amount, category, vendor, date: today })
      setError(res.error ? `Not saved: ${res.error.message}` : '')
      if (!res.error) { hapticSuccess(); setAmount(''); setVendor(''); await reload() }
    } finally { setSaving(false) }
  }

  const handleDelete = async (id) => {
    if (!user?.id) return
    const { error: e } = await deleteBusinessExpense(user.id, id)
    if (e) { setError(e.message); return }
    setRows((prev) => prev.filter((r) => r.id !== id))
    hapticTap()
  }

  return (
    <div className="page-container space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <BudgetModeSwitch />
        <Link href="/accounts?tab=automations" className="lm-chip"><Zap size={12} /> Razorpay</Link>
      </div>

      {/* Compact Revenue vs Spend Hero */}
      <section className="lm-card lm-card-accent grid grid-cols-3 gap-2 text-center">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Revenue</div>
          <div className="text-lg font-extrabold text-emerald-400 num">{formatMoney(monthRevenue)}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Spent</div>
          <div className="text-lg font-extrabold text-white num">{formatMoney(summary.total)}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Net</div>
          <div className={`text-lg font-extrabold num ${monthRevenue - summary.total >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
            {formatMoney(monthRevenue - summary.total)}
          </div>
        </div>
      </section>

      <form onSubmit={handleAdd} className="lm-card space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <input type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount (₹)" className="lm-input num" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="lm-select">
            {BIZ_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </div>
        <div className="flex gap-2">
          <input type="text" value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="Vendor / note" className="lm-input flex-1" />
          <button type="submit" disabled={!amount || saving} className="lm-btn-primary shrink-0"><Plus size={15} /> Add</button>
        </div>
      </form>

      {error && <p role="alert" className="text-rose-400 text-xs">{error}</p>}

      <div className="space-y-2.5">
        <Accordion id="revenue" openId={openId} setOpenId={setOpenId} title="Razorpay & business revenue" right={revRows.length}>
          {revRows.length === 0 ? (
            <div className="space-y-2 text-xs text-slate-400">
              <p>No Razorpay enrollments captured yet.</p>
              <Link href="/accounts?tab=automations" className="lm-chip inline-flex no-underline"><Zap size={12} /> Open Webhook Dashboard</Link>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {revRows.slice(0, 12).map((r) => (
                <div key={r.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-white font-semibold truncate">{r.merchant || r.description || 'Razorpay Enrollment'}</div>
                    <div className="text-[10px] text-slate-400 truncate">{r.date}{r.description && r.description !== r.merchant ? ` · ${r.description}` : ''}</div>
                  </div>
                  <span className="font-bold num text-emerald-400 shrink-0">+{formatMoney(r.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </Accordion>

        <Accordion id="entries" openId={openId} setOpenId={setOpenId} title={`${monthLabel(thisMonth)} expenses`} right={summary.rows.length}>
          {summary.rows.length === 0 ? <div className="text-xs text-slate-400">No business expenses this month.</div> : (
            <div className="divide-y divide-white/[0.06]">
              {summary.rows.slice(0, 12).map((r) => (
                <div key={r.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-white font-semibold truncate">{r.vendor || r.description || bizCategory(r.category).label}</div>
                    <div className="text-[10px] text-slate-400">{r.date} · {bizCategory(r.category).label}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold num text-white">{formatMoney(r.amount)}</span>
                    <button type="button" onClick={() => handleDelete(r.id)} className="text-slate-400 hover:text-rose-400 bg-transparent border-0 cursor-pointer" aria-label="Delete"><Trash2 size={13} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Accordion>

        <Accordion id="cats" openId={openId} setOpenId={setOpenId} title="By category" right={summary.byCategory.length}>
          <div className="space-y-2">
            {summary.byCategory.map((c) => {
              const pct = summary.total ? Math.round((c.amount / summary.total) * 100) : 0
              return (
                <div key={c.id} className="space-y-1">
                  <div className="flex justify-between text-xs"><span className="text-slate-200">{c.label}</span><span className="num text-slate-300">{formatMoney(c.amount)} ({pct}%)</span></div>
                  <div className="lm-track" style={{ height: 5 }}><div className="lm-fill" style={{ width: `${Math.max(3, pct)}%` }} /></div>
                </div>
              )
            })}
          </div>
        </Accordion>

        <Accordion id="bizsubs" openId={openId} setOpenId={setOpenId} title="Recurring subscriptions">
          <SubscriptionsPanel userId={user?.id} scope="business" onLogged={reload} />
        </Accordion>
      </div>
    </div>
  )
}
