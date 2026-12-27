'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, ArrowUp, Mic, MicOff, Camera, FileSpreadsheet, SlidersHorizontal, Sparkles, Check, ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { parseNaturalUtterance } from '@/lib/utils/nlpParser'
import { BUDGET_CATEGORIES, addBudgetExpense, getCategoryById } from '@/lib/utils/budget'
import { BIZ_CATEGORIES, addBusinessExpense } from '@/lib/utils/businessExpenses'
import { fetchMoneyExtras, PAYMENT_MODE_LABELS } from '@/lib/utils/accounts'
import { getLocalDateStr } from '@/lib/utils/dates'
import { formatMoney } from '@/lib/utils/money'
import { hapticSuccess, hapticTap } from '@/lib/utils/celebrate'

const VOICE_EXAMPLES = [
  '"Maybe today I had a coffee for 450 rupees, paid through Google Pay"',
  '"Coffee 250 and auto 120 via GPay"',
  '"Swiggy lunch 420 yesterday"',
  '"Received 25000 salary in bank"',
  '"Short form: Coffee 450"',
]

export default function QuickAddSheet({ open, onClose, userId, onSaved, defaultLedger = 'personal' }) {
  const [text, setText] = useState('')
  const [ledger, setLedger] = useState(defaultLedger)
  const [manual, setManual] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [aiMode, setAiMode] = useState('') // '' | 'ai' | 'local'
  const [aiItems, setAiItems] = useState(null)
  const [listening, setListening] = useState(false)
  const [showTips, setShowTips] = useState(false)
  const [customCats, setCustomCats] = useState([])
  const [accounts, setAccounts] = useState([])
  const fileRef = useRef(null)
  const recRef = useRef(null)
  const latestTranscriptRef = useRef('')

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

  // Instant zero-latency local extraction (drops fillers, splits multi-item speech)
  const localItems = useMemo(() => {
    if (!text.trim()) return []
    return parseNaturalUtterance(text, customCats)
  }, [text, customCats])

  const previewItems = aiItems?.length ? aiItems : localItems
  const primaryItem = previewItems[0] || null

  // Refine a finished voice transcript through /api/ai/parse (uses Gemini AI if configured)
  const refineWithAI = async (utterance) => {
    const clean = String(utterance || '').trim()
    if (!clean) return
    try {
      const res = await fetch('/api/ai/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean }),
      })
      if (!res.ok) return
      const json = await res.json()
      if (json.mode === 'ai' && Array.isArray(json.items) && json.items.length > 0) {
        setAiItems(json.items)
        setAiMode('ai')
        setStatus('Smart AI cleaned up your speech — tap Save!')
      } else {
        setAiMode('local')
      }
    } catch {
      setAiMode('local')
    }
  }

  const openDetails = () => {
    if (!manual && primaryItem) {
      setForm((prev) => ({
        ...prev,
        tx_type: primaryItem.tx_type || 'expense',
        amount: primaryItem.amount > 0 ? String(primaryItem.amount) : prev.amount,
        merchant: primaryItem.merchant || prev.merchant,
        category: primaryItem.category || prev.category,
        date: primaryItem.date || prev.date,
        payment_mode: primaryItem.payment_mode || prev.payment_mode,
        exclude_daily: primaryItem.tx_type === 'income' || primaryItem.category === 'subscriptions',
      }))
    }
    setManual((m) => !m)
  }

  const toggleVoice = () => {
    const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
    if (!SR) {
      setStatus('Voice input needs Chrome or Safari — you can still type casually above.')
      return
    }
    if (listening && recRef.current) {
      recRef.current.stop()
      setListening(false)
      return
    }
    latestTranscriptRef.current = ''
    setAiItems(null)
    setAiMode('')
    const rec = new SR()
    rec.lang = 'en-IN'
    rec.interimResults = true
    rec.continuous = false
    rec.onresult = (e) => {
      const transcript = Array.from(e.results).map((r) => r[0].transcript).join(' ')
      latestTranscriptRef.current = transcript
      setText(transcript)
      setManual(false)
    }
    rec.onend = () => {
      setListening(false)
      if (latestTranscriptRef.current.trim()) {
        refineWithAI(latestTranscriptRef.current)
      }
    }
    rec.onerror = () => {
      setListening(false)
      setStatus('Mic stopped — check microphone permission in your browser.')
    }
    recRef.current = rec
    setListening(true)
    setStatus('Listening… speak naturally like "today I had coffee for 450 via GPay"')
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
        if (json.mode === 'ai' && (json.items?.length || json.result?.amount)) {
          const items = json.items?.length ? json.items : [json.result]
          setAiItems(items)
          setAiMode('ai')
          setStatus(`Extracted ${items.length} payment${items.length > 1 ? 's' : ''} — tap Save!`)
          return
        }
        setStatus(json.message || 'Add GEMINI_API_KEY in Vercel for automatic image OCR, or speak/type below.')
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

    const toSave = manual
      ? [{ ...form, amount: parseFloat(form.amount), ledger }]
      : previewItems.filter((it) => Number(it.amount) > 0)

    if (!toSave.length) {
      setStatus('Say or type an amount — e.g. "had coffee for 450 via Google Pay"')
      return
    }

    setSaving(true)
    setStatus('')
    try {
      const tags = String(form.tags || '').split(',').map((t) => t.trim()).filter(Boolean)
      for (const item of toSave) {
        const targetLedger = item.ledger === 'business' || ledger === 'business' ? 'business' : 'personal'
        const cat = getCategoryById(item.category, customCats)
        const cleanTitle = String(item.merchant || item.description || cat?.shortLabel || 'Expense').trim()
        if (targetLedger === 'business') {
          const res = await addBusinessExpense(userId, {
            date: item.date || getLocalDateStr(),
            amount: Number(item.amount),
            category: BIZ_CATEGORIES.some((c) => c.id === item.category) ? item.category : 'software',
            vendor: cleanTitle,
            description: cleanTitle,
            payment_mode: ['upi', 'card', 'cash', 'bank'].includes(item.payment_mode) ? item.payment_mode : 'upi',
          })
          if (res?.error) { setStatus(res.error.message); return }
        } else {
          await addBudgetExpense(userId, {
            date: item.date || getLocalDateStr(),
            amount: Number(item.amount),
            category: item.category || (item.tx_type === 'income' ? 'income' : 'other'),
            merchant: cleanTitle,
            description: cleanTitle,
            tx_type: item.tx_type || 'expense',
            payment_mode: item.payment_mode || 'upi',
            account_id: form.account_id || null,
            source: aiMode === 'ai' ? 'voice_ai' : (item.source || 'voice_nlp'),
            tags,
            external_ref: item.external_ref || null,
            exclude_daily: item.tx_type === 'income' || !!form.exclude_daily || !!cat?.defaultExcludeDaily,
          })
        }
      }
      hapticSuccess()
      setText('')
      setAiItems(null)
      setAiMode('')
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

  const hasValidPreview = !manual && previewItems.some((i) => Number(i.amount) > 0)

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="lm-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            className="lm-sheet"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-white/[0.08] grid place-items-center text-zinc-200 border-0 cursor-pointer" aria-label="Close">
                  <X size={16} />
                </button>
                <h2 className="text-base font-bold text-white">Smart Add</h2>
              </div>
              <div className="lm-seg">
                <button type="button" onClick={() => setLedger('personal')} className={`lm-seg-btn ${ledger === 'personal' ? 'is-active' : ''}`} style={{ padding: '5px 11px', fontSize: '0.74rem' }}>Personal</button>
                <button type="button" onClick={() => setLedger('business')} className={`lm-seg-btn ${ledger === 'business' ? 'is-active' : ''}`} style={{ padding: '5px 11px', fontSize: '0.74rem' }}>Business</button>
              </div>
            </div>

            {/* Clean Extracted Preview — ALL fillers stripped! */}
            {hasValidPreview && (
              <div className="mb-3 space-y-2">
                {previewItems.filter((i) => Number(i.amount) > 0).map((it, idx) => {
                  const cat = getCategoryById(it.category, customCats)
                  return (
                    <div key={`${it.merchant}-${it.amount}-${idx}`} className="p-3.5 rounded-2xl border border-[var(--lm-accent)]/35 bg-[#161d28] flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Sparkles size={14} style={{ color: 'var(--lm-accent-soft)' }} className="shrink-0" />
                          <span className="text-sm font-bold text-white truncate">{it.merchant}</span>
                          {aiMode === 'ai' && <span className="lm-badge lm-badge-accent">AI</span>}
                        </div>
                        <div className="text-xs text-slate-300 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span>{cat?.shortLabel || it.category}</span>
                          <span>·</span>
                          <span>{PAYMENT_MODE_LABELS[it.payment_mode] || it.payment_mode?.toUpperCase()}</span>
                          <span>·</span>
                          <span className={it.tx_type === 'income' ? 'text-emerald-400 font-semibold' : ''}>
                            {it.tx_type === 'income' ? 'Received' : 'Spent'}
                          </span>
                          {it.ledger === 'business' && <span className="lm-badge lm-badge-accent">Business</span>}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`text-lg font-extrabold num ${it.tx_type === 'income' ? 'text-emerald-400' : 'text-white'}`}>
                          {it.tx_type === 'income' ? '+' : ''}{formatMoney(it.amount)}
                        </div>
                        <div className="text-[11px] text-slate-400">{it.dateLabel || it.date}</div>
                      </div>
                    </div>
                  )
                })}
                <p className="text-[11px] text-slate-400 px-1">Filler words automatically removed. Only the clean item & amount are saved.</p>
              </div>
            )}

            <form onSubmit={submit} className="space-y-3">
              {/* Big, effortless Smart Voice + Text Bar */}
              <div className={`flex items-center gap-2 rounded-2xl bg-[#161d28] border px-3 py-2.5 transition-all ${listening ? 'border-rose-400 shadow-[0_0_0_3px_rgba(251,113,133,0.2)]' : 'border-white/[0.12] focus-within:border-[var(--lm-accent)]'}`}>
                <button
                  type="button"
                  onClick={toggleVoice}
                  className={`w-10 h-10 rounded-full grid place-items-center shrink-0 border-0 cursor-pointer transition-all ${listening ? 'bg-rose-500 text-white animate-pulse' : ''}`}
                  style={listening ? undefined : { background: 'rgba(52, 211, 153, 0.16)', color: 'var(--lm-accent-soft)' }}
                  title="Tap to speak naturally"
                  aria-label="Smart voice input"
                >
                  {listening ? <MicOff size={18} /> : <Mic size={18} />}
                </button>
                <input
                  type="text"
                  value={text}
                  onChange={(e) => { setText(e.target.value); setAiItems(null); setAiMode(''); setManual(false) }}
                  placeholder='Speak or type: "had coffee for 450 via GPay"'
                  autoFocus
                  className="flex-1 bg-transparent border-0 text-sm text-white placeholder:text-slate-400 outline-none min-w-0"
                />
                <button type="button" onClick={() => fileRef.current?.click()} className="p-2 rounded-xl text-slate-300 hover:text-white bg-transparent border-0 cursor-pointer" title="Scan payment screenshot" aria-label="Scan screenshot">
                  <Camera size={18} />
                </button>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleImagePick} />
                <Link href="/accounts?tab=capture" onClick={onClose} className="p-2 rounded-xl text-slate-300 hover:text-white" title="Import bank statement">
                  <FileSpreadsheet size={18} />
                </Link>
                <button
                  type="submit"
                  disabled={saving || (!hasValidPreview && !form.amount)}
                  className="w-10 h-10 rounded-full grid place-items-center shrink-0 border-0 cursor-pointer disabled:opacity-40"
                  style={{ background: 'var(--lm-accent)', color: '#03150d' }}
                  aria-label="Save transaction"
                >
                  {hasValidPreview ? <Check size={19} strokeWidth={2.8} /> : <ArrowUp size={18} strokeWidth={2.6} />}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => setShowTips((v) => !v)} className="text-xs text-slate-300 flex items-center gap-1 bg-transparent border-0 cursor-pointer p-0">
                  Talk naturally — examples <ChevronDown size={13} className={`transition-transform ${showTips ? 'rotate-180' : ''}`} />
                </button>
                <button type="button" onClick={openDetails} className="lm-chip shrink-0" style={{ padding: '5px 11px', fontSize: '0.72rem' }}>
                  <SlidersHorizontal size={12} /> {manual ? 'Voice / Text' : 'Edit fields'}
                </button>
              </div>

              {showTips && (
                <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.08] space-y-1.5">
                  {VOICE_EXAMPLES.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => {
                        hapticTap()
                        const cleaned = ex.replace(/^Short form:\s*/i, '').replace(/^"|"$/g, '')
                        setText(cleaned)
                        setAiItems(null)
                        setManual(false)
                      }}
                      className="block w-full text-left text-xs text-slate-200 hover:text-white py-1 bg-transparent border-0 cursor-pointer"
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              )}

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
                  <input className="lm-input" type="text" placeholder="Item / shop (e.g. Coffee)" value={form.merchant} onChange={(e) => setForm((f) => ({ ...f, merchant: e.target.value }))} />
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
                    <label className="flex items-center gap-2 text-xs text-slate-300">
                      <input type="checkbox" checked={form.exclude_daily} onChange={(e) => setForm((f) => ({ ...f, exclude_daily: e.target.checked }))} />
                      Exclude from daily spend limit (count in monthly bills)
                    </label>
                  )}
                  <button type="submit" disabled={saving || !form.amount} className="lm-btn-primary w-full">
                    {saving ? 'Saving…' : 'Save payment'}
                  </button>
                </div>
              )}

              {status && <p className="text-xs text-emerald-300 font-medium">{status}</p>}
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
