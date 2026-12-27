'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Trash2, Copy } from 'lucide-react'
import { BUDGET_CATEGORIES, updateBudgetExpense, deleteBudgetExpense, addBudgetExpense } from '@/lib/utils/budget'
import { PAYMENT_MODE_LABELS } from '@/lib/utils/accounts'
import { getLocalDateStr } from '@/lib/utils/dates'
import { useIsBrowser, useOverlayEffect } from '@/lib/hooks/useOverlay'

function EditForm({ row, onClose, userId, customCats, accounts, onChanged }) {
  const [f, setF] = useState(() => ({
    date: row.date || getLocalDateStr(),
    amount: String(row.amount ?? ''),
    merchant: row.merchant || '',
    description: String(row.description || '').replace(/\s*\[[^\]]*\]/g, ''),
    category: row.category === 'utilities' ? 'subscriptions' : (row.category || 'other'),
    tx_type: row.tx_type || (row.category === 'income' || row.category === 'salary' ? 'income' : 'expense'),
    payment_mode: row.payment_mode || 'upi',
    account_id: row.account_id || '',
    tags: Array.isArray(row.tags) ? row.tags.join(', ') : '',
    exclude_daily: !!row.exclude_daily,
  }))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const save = async (e) => {
    e.preventDefault()
    const amt = parseFloat(f.amount)
    if (!(amt > 0)) { setErr('Amount must be > 0'); return }
    setBusy(true)
    const { error } = await updateBudgetExpense(userId, row.id, {
      date: f.date,
      amount: amt,
      merchant: f.merchant.trim() || null,
      description: f.description.trim(),
      category: f.category,
      tx_type: f.tx_type,
      payment_mode: f.payment_mode || null,
      account_id: f.account_id || null,
      tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean),
      exclude_daily: !!f.exclude_daily,
    })
    setBusy(false)
    if (error) { setErr(error.message); return }
    onChanged?.()
    onClose()
  }

  const remove = async () => {
    if (!confirm('Delete this transaction?')) return
    setBusy(true)
    const { error } = await deleteBudgetExpense(userId, row.id)
    setBusy(false)
    if (error) { setErr(error.message); return }
    onChanged?.()
    onClose()
  }

  const duplicate = async () => {
    setBusy(true)
    await addBudgetExpense(userId, {
      date: getLocalDateStr(),
      amount: parseFloat(f.amount) || 0,
      merchant: f.merchant,
      description: f.description,
      category: f.category,
      tx_type: f.tx_type,
      payment_mode: f.payment_mode,
      account_id: f.account_id || null,
      exclude_daily: !!f.exclude_daily,
    })
    setBusy(false)
    onChanged?.()
    onClose()
  }

  const cats = [
    ...BUDGET_CATEGORIES,
    ...customCats.filter((c) => (c.scope || 'personal') === 'personal').map((c) => ({ id: c.slug, shortLabel: c.label })),
  ]

  return (
    <form onSubmit={save} className="space-y-2.5">
      <div className="lm-seg w-full">
        {['expense', 'income', 'transfer'].map((t) => (
          <button key={t} type="button" onClick={() => setF((x) => ({ ...x, tx_type: t }))} className={`lm-seg-btn flex-1 capitalize ${f.tx_type === t ? 'is-active' : ''}`}>
            {t === 'expense' ? 'Spent' : t === 'income' ? 'Received' : 'Transfer'}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <input className="lm-input num" type="number" step="0.01" value={f.amount} onChange={(e) => setF((x) => ({ ...x, amount: e.target.value }))} placeholder="Amount" />
        <input className="lm-input" type="date" value={f.date} onChange={(e) => setF((x) => ({ ...x, date: e.target.value }))} />
      </div>
      <input className="lm-input" type="text" value={f.merchant} onChange={(e) => setF((x) => ({ ...x, merchant: e.target.value }))} placeholder="Merchant / shop" />
      <input className="lm-input" type="text" value={f.description} onChange={(e) => setF((x) => ({ ...x, description: e.target.value }))} placeholder="Description" />
      <div className="grid grid-cols-2 gap-2">
        <select className="lm-select" value={f.category} onChange={(e) => setF((x) => ({ ...x, category: e.target.value }))}>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.shortLabel}</option>)}
        </select>
        <select className="lm-select" value={f.payment_mode} onChange={(e) => setF((x) => ({ ...x, payment_mode: e.target.value }))}>
          {Object.entries(PAYMENT_MODE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <select className="lm-select" value={f.account_id} onChange={(e) => setF((x) => ({ ...x, account_id: e.target.value }))}>
          <option value="">Account (none)</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <input className="lm-input" type="text" value={f.tags} onChange={(e) => setF((x) => ({ ...x, tags: e.target.value }))} placeholder="Tags (comma sep)" />
      </div>
      <label className="flex items-center gap-2 text-xs text-slate-300">
        <input type="checkbox" checked={f.exclude_daily} onChange={(e) => setF((x) => ({ ...x, exclude_daily: e.target.checked }))} />
        Exclude from daily spend allowance
      </label>
      {err && <p className="text-xs text-rose-400">{err}</p>}
      <div className="flex gap-2 pt-1">
        <button type="submit" disabled={busy} className="lm-btn-primary flex-1">{busy ? 'Saving…' : 'Save changes'}</button>
        <button type="button" disabled={busy} onClick={duplicate} className="lm-btn-ghost" title="Duplicate to today" aria-label="Duplicate"><Copy size={15} /></button>
        <button type="button" disabled={busy} onClick={remove} className="lm-btn-ghost text-rose-400" title="Delete" aria-label="Delete"><Trash2 size={15} /></button>
      </div>
    </form>
  )
}

export default function EditExpenseSheet({ row, open, onClose, userId, customCats = [], accounts = [], onChanged }) {
  const isBrowser = useIsBrowser()
  useOverlayEffect(open && !!row, onClose)
  if (!isBrowser) return null

  return createPortal(
    <AnimatePresence>
      {open && row && (
        <motion.div className="lm-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} role="dialog" aria-modal="true" aria-label="Edit transaction">
          <motion.div className="lm-sheet lm-sheet-shell" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} transition={{ duration: 0.16 }} onClick={(e) => e.stopPropagation()}>
            <div className="lm-sheet-head">
              <h2 className="text-base font-bold text-white">Edit transaction</h2>
              <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-white/[0.08] grid place-items-center text-slate-200 border-0 cursor-pointer" aria-label="Close"><X size={16} /></button>
            </div>
            <div className="lm-sheet-body">
              <EditForm key={row.id} row={row} onClose={onClose} userId={userId} customCats={customCats} accounts={accounts} onChanged={onChanged} />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
