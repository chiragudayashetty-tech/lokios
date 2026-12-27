'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, ArrowUp, Mic, MicOff, Camera, FileSpreadsheet, SlidersHorizontal, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { parseQuickText, parseIndianSms } from '@/lib/utils/nlpParser'
import { BUDGET_CATEGORIES, addBudgetExpense, getCategoryById } from '@/lib/utils/budget'
import { BIZ_CATEGORIES, addBusinessExpense } from '@/lib/utils/businessExpenses'
import { fetchMoneyExtras, PAYMENT_MODE_LABELS } from '@/lib/utils/accounts'
import { getLocalDateStr } from '@/lib/utils/dates'
import { formatMoney } from '@/lib/utils/money'
import { hapticSuccess, hapticTap } from '@/lib/utils/celebrate'

export default function QuickAddSheet({ open, onClose, userId, onSaved, defaultLedger = 'personal' }) {
  const [text, setText] = useState('')
  const [ledger, setLedger] = useState(defaultLedger)
  const [manual, setManual] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [listening, setListening] = useState(false)
  const [customCats, setCustomCats] = useState([])
  const [accounts, setAccounts] = useState([])
  const fileRef = useRef(null)
  const recRef = useRef(null)

  // Manual override fields
  const [form, setForm] = useState({
    tx_type: 'expense',
    amount: '',
    merchant: '',
    category: 'food',
    date: getLocalDateStr(),
    payment_mode: 'upi',
    account_id: '',
    tags: '',
    exclude_daily: false,
  })

  useEffect(() => {
    if (!open || !userId) return
    let active = true
    fetchMoneyExtras(userId).then((ex) => {
      if (!active) return
      setCustomCats(ex.customCats || [])
      setAccounts(ex.accounts || [])
    }).catch(() => {})
    return () => { active = false }
  }, [open, userId])

  const parsed = useMemo(() => {
    if (!text.trim()) return null
    const looksLikeSms = /\b(debited|credited|a\/c|upi\/|avl bal|utr|ref no)\b/i.test(text)
    if (looksLikeSms) {
      const s = parseIndianSms(text, customCats)
      return s && !s.ignored ? s : parseQuickText(text, customCats)
    }
    return parseQuickText(text, customCats)
  }, [text, customCats])

  const openDetails = () => {
    if (!manual && parsed) {
      setForm((prev) => ({
        ...prev,
        tx_type: parsed.tx_type || 'expense',
        amount: parsed.amount > 0 ? String(parsed.amount) : prev.amount,
        merchant: parsed.merchant || prev.merchant,
        category: parsed.category || prev.category,
        date: parsed.date || prev.date,
        payment_mode: parsed.payment_mode || prev.payment_mode,
        exclude_daily: parsed.tx_type === 'income' || parsed.category === 'subscriptions',
      }))
    }
    setManual((m) => !m)
  }

  const toggleVoice = () => {
    const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
    if (!SR) {
      setStatus('Voice input is not supported in this browser — try Chrome or Safari.')
      return
    }
    if (listening && recRef.current) {
      recRef.current.stop()
      setListening(false)
      return
    }
    const rec = new SR()
    rec.lang = 'en-IN'
    rec.interimResults = true
    rec.onresult = (e) => {
      const transcript = Array.from(e.results).map((r) => r[0].transcript).join(' ')
      setText(transcript)
    }
    rec.onend = () => setListening(false)
    rec.onerror = () => { setListening(false); setStatus('Mic stopped — check browser microphone permission.') }
    recRef.current = rec
    setListening(true)
    setStatus('Listening… say "Coffee 250 at Blue Tokai via GPay"')
    rec.start()
  }

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setStatus('Scanning payment screenshot…')
    const reader = new FileReader()
    reader.onload = async () => {
      try {
        const res = await fetch('/api/ai/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64: reader.result, mimeType: file.type || 'image/png', text }),
        })
        const json = await res.json()
        if (json.mode === 'ai' && json.result) {
          const item = Array.isArray(json.result.items) ? json.result.items[0] : json.result
          if (item?.amount) {
            setForm((prev) => ({
              ...prev,
              tx_type: item.tx_type || 'expense',
              amount: String(item.amount),
              merchant: item.merchant || '',
              category: item.category || 'other',
              date: item.date || getLocalDateStr(),
              payment_mode: item.payment_mode || 'upi',
            }))
            setManual(true)
            setStatus('Extracted from screenshot — review and save!')
            return
          }
        }
        setStatus(json.message || 'Add GEMINI_API_KEY in Vercel for automatic image OCR, or type the amount below.')
        setManual(true)
      } catch {
        setStatus('Could not scan image — enter details below.')
        setManual(true)
      }
    }
    reader.readAsDataURL(file)
  }

  const submit = async (e) => {
    e?.preventDefault()
    if (!userId || saving) return
    const active = manual ? form : (parsed ? { ...form, ...parsed, amount: parsed.amount || form.amount } : form)
    const amt = parseFloat(active.amount)
    if (!(amt > 0)) {
      setStatus('Include an amount — e.g. "Lunch at Swiggy 450 today"')
      return
    }
    setSaving(true)
    setStatus('')
    try {
      const cat = getCategoryById(active.category, customCats)
      const tags = String(form.tags || '').split(',').map((t) => t.trim()).filter(Boolean)
      if (ledger === 'business') {
        const res = await addBusinessExpense(userId, {
          date: active.date || getLocalDateStr(),
          amount: amt,
          category: BIZ_CATEGORIES.some((c) => c.id === active.category) ? active.category : 'software',
          vendor: active.merchant || '',
          description: text.trim() || active.merchant || '',
          payment_mode: ['upi', 'card', 'cash', 'bank'].includes(active.payment_mode) ? active.payment_mode : 'upi',
        })
        if (res?.error) { setStatus(res.error.message); return }
      } else {
        await addBudgetExpense(userId, {
          date: active.date || getLocalDateStr(),
          amount: amt,
          category: active.category || (active.tx_type === 'income' ? 'income' : 'other'),
          merchant: active.merchant || '',
          description: text.trim() || active.merchant || '',
          tx_type: active.tx_type || 'expense',
          payment_mode: active.payment_mode || 'upi',
          account_id: form.account_id || null,
          source: parsed?.source || 'manual',
          tags,
          external_ref: parsed?.external_ref || null,
          exclude_daily: active.tx_type === 'income' || !!form.exclude_daily || !!cat?.defaultExcludeDaily,
        })
      }
      hapticSuccess()
      setText('')
      setForm((prev) => ({ ...prev, amount: '', merchant: '', tags: '', date: getLocalDateStr() }))
      setManual(false)
      setStatus('')
      onSaved?.()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const allPersonalCats = [
    ...BUDGET_CATEGORIES,
    ...customCats.filter((c) => (c.scope || 'personal') === 'personal').map((c) => ({ id: c.slug, shortLabel: c.label, color: c.color })),
  ]

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="lm-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="lm-sheet"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-white/[0.08] grid place-items-center text-zinc-300" aria-label="Close">
                  <X size={16} />
                </button>
                <h2 className="text-sm font-bold text-white">Add a payment</h2>
              </div>
              <div className="lm-seg">
                <button type="button" onClick={() => setLedger('personal')} className={`lm-seg-btn ${ledger === 'personal' ? 'is-active' : ''}`} style={{ padding: '4px 10px', fontSize: '0.72rem' }}>Personal</button>
                <button type="button" onClick={() => setLedger('business')} className={`lm-seg-btn ${ledger === 'business' ? 'is-active' : ''}`} style={{ padding: '4px 10px', fontSize: '0.72rem' }}>Business</button>
              </div>
            </div>

            {/* Live Parsed Preview Pill (AboutMoney signature) */}
            {parsed && parsed.amount > 0 && !manual && (
              <div className="mb-3 p-3.5 rounded-2xl border border-white/[0.1] bg-[#16191b] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Sparkles size={13} style={{ color: 'var(--lm-accent-soft)' }} />
                    <span className="text-sm font-bold text-white truncate">{parsed.merchant}</span>
                  </div>
                  <div className="text-xs text-zinc-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <span>{getCategoryById(parsed.category, customCats)?.shortLabel || parsed.category}</span>
                    <span>·</span>
                    <span>{PAYMENT_MODE_LABELS[parsed.payment_mode] || parsed.payment_mode?.toUpperCase()}</span>
                    <span>·</span>
                    <span className={parsed.tx_type === 'income' ? 'text-emerald-400 font-semibold' : ''}>
                      {parsed.tx_type === 'income' ? 'Received' : 'Spent'}
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`text-base font-extrabold num ${parsed.tx_type === 'income' ? 'text-emerald-400' : 'text-white'}`}>
                    {parsed.tx_type === 'income' ? '+' : ''}{formatMoney(parsed.amount)}
                  </div>
                  <div className="text-[11px] text-zinc-400">{parsed.dateLabel || parsed.date}</div>
                </div>
              </div>
            )}

            <form onSubmit={submit} className="space-y-3">
              {/* Smart text input bar */}
              <div className="flex items-center gap-2 rounded-2xl bg-[#16191b] border border-white/[0.12] px-3 py-2 focus-within:border-[var(--lm-accent)]">
                <input
                  type="text"
                  value={text}
                  onChange={(e) => { setText(e.target.value); setManual(false) }}
                  placeholder='Type like a text: "Dinner at Toit 1450 yesterday"'
                  autoFocus
                  className="flex-1 bg-transparent border-0 text-sm text-white placeholder:text-zinc-500 outline-none min-w-0"
                />
                <button type="button" onClick={toggleVoice} className={`p-1.5 rounded-xl ${listening ? 'text-rose-400 bg-rose-500/15' : 'text-zinc-400 hover:text-white'}`} title="Voice input" aria-label="Voice input">
                  {listening ? <MicOff size={17} /> : <Mic size={17} />}
                </button>
                <button type="button" onClick={() => fileRef.current?.click()} className="p-1.5 rounded-xl text-zinc-400 hover:text-white" title="Scan payment screenshot" aria-label="Scan screenshot">
                  <Camera size={17} />
                </button>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleImagePick} />
                <Link href="/accounts?tab=capture" onClick={onClose} className="p-1.5 rounded-xl text-zinc-400 hover:text-white" title="Import bank statement">
                  <FileSpreadsheet size={17} />
                </Link>
                <button
                  type="submit"
                  disabled={saving || (!parsed?.amount && !form.amount)}
                  className="w-8 h-8 rounded-full grid place-items-center shrink-0 border-0 cursor-pointer disabled:opacity-40"
                  style={{ background: 'var(--lm-accent)', color: '#041108' }}
                  aria-label="Save transaction"
                >
                  <ArrowUp size={17} strokeWidth={2.6} />
                </button>
              </div>

              <div className="flex items-center justify-between">
                <div className="lm-scroll-x">
                  {['Coffee 250 gpay', 'Swiggy 420', 'Fuel 1000 card', 'Received 25000'].map((ex) => (
                    <button key={ex} type="button" onClick={() => { hapticTap(); setText(ex); setManual(false) }} className="lm-chip" style={{ padding: '4px 10px', fontSize: '0.7rem' }}>
                      {ex}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={openDetails} className="lm-chip shrink-0 ml-2" style={{ padding: '4px 10px', fontSize: '0.7rem' }}>
                  <SlidersHorizontal size={12} /> {manual ? 'Quick' : 'Details'}
                </button>
              </div>

              {manual && (
                <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
                  <div className="lm-seg w-full">
                    {['expense', 'income', 'transfer'].map((t) => (
                      <button key={t} type="button" onClick={() => setForm((f) => ({ ...f, tx_type: t, category: t === 'income' ? 'income' : f.category }))} className={`lm-seg-btn flex-1 capitalize ${form.tx_type === t ? 'is-active' : ''}`}>
                        {t === 'expense' ? 'Spent' : t === 'income' ? 'Received' : 'Transfer'}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input className="lm-input num" type="number" step="0.01" inputMode="decimal" placeholder="Amount (₹)" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
                    <input className="lm-input" type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
                  </div>
                  <input className="lm-input" type="text" placeholder="Merchant / shop / description" value={form.merchant} onChange={(e) => setForm((f) => ({ ...f, merchant: e.target.value }))} />
                  <div className="grid grid-cols-2 gap-2">
                    <select className="lm-select" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
                      {(ledger === 'business' ? BIZ_CATEGORIES.map((c) => ({ id: c.id, shortLabel: c.label })) : allPersonalCats).map((c) => (
                        <option key={c.id} value={c.id}>{c.shortLabel}</option>
                      ))}
                    </select>
                    <select className="lm-select" value={form.payment_mode} onChange={(e) => setForm((f) => ({ ...f, payment_mode: e.target.value }))}>
                      {Object.entries(PAYMENT_MODE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select className="lm-select" value={form.account_id} onChange={(e) => setForm((f) => ({ ...f, account_id: e.target.value }))}>
                      <option value="">Account (optional)</option>
                      {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                    <input className="lm-input" type="text" placeholder="Tags (comma sep)" value={form.tags} onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))} />
                  </div>
                  {ledger === 'personal' && form.tx_type === 'expense' && (
                    <label className="flex items-center gap-2 text-xs text-zinc-300">
                      <input type="checkbox" checked={form.exclude_daily} onChange={(e) => setForm((f) => ({ ...f, exclude_daily: e.target.checked }))} />
                      Exclude from daily spend limit (count in monthly bills)
                    </label>
                  )}
                  <button type="submit" disabled={saving || !form.amount} className="lm-btn-primary w-full">
                    {saving ? 'Saving…' : 'Save payment'}
                  </button>
                </div>
              )}

              {status && <p className="text-xs text-amber-300">{status}</p>}
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
