'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Mic, MicOff, Camera, FileSpreadsheet, SlidersHorizontal, Sparkles, Check, ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { parseNaturalUtterance } from '@/lib/utils/nlpParser'
import { BUDGET_CATEGORIES, addBudgetExpense, getCategoryById } from '@/lib/utils/budget'
import { BIZ_CATEGORIES, addBusinessExpense } from '@/lib/utils/businessExpenses'
import { fetchMoneyExtras, PAYMENT_MODE_LABELS } from '@/lib/utils/accounts'
import { getLocalDateStr } from '@/lib/utils/dates'
import { formatMoney } from '@/lib/utils/money'
import { hapticSuccess, hapticTap } from '@/lib/utils/celebrate'
import { useIsBrowser, useOverlayEffect } from '@/lib/hooks/useOverlay'

const VOICE_EXAMPLES = [
  'Maybe today I had a coffee for 450 rupees, paid through Google Pay',
  'Coffee 250 and auto 120 via GPay',
  'Swiggy lunch 420 yesterday',
  'Received 25000 salary in bank',
  'Business expense Vercel 2400 upi',
]

export default function QuickAddSheet({ open, onClose, userId, onSaved, defaultLedger = 'personal' }) {
  const isBrowser = useIsBrowser()
  useOverlayEffect(open, onClose)
  const [text, setText] = useState('')
  const [ledger, setLedger] = useState(defaultLedger)
  const [manual, setManual] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [aiMode, setAiMode] = useState('')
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

  const localItems = useMemo(() => {
    if (!text.trim()) return []
    return parseNaturalUtterance(text, customCats)
  }, [text, customCats])

  const previewItems = aiItems?.length ? aiItems : localItems
  const primaryItem = previewItems[0] || null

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
        setStatus('AI cleaned up your speech — tap Save!')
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
      setStatus('Voice input needs Chrome or Safari — type below or use iPhone dictation mic on your keyboard.')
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
      if (latestTranscriptRef.current.trim()) refineWithAI(latestTranscriptRef.current)
    }
    rec.onerror = () => {
      setListening(false)
      setStatus('Mic stopped — check microphone permission or use your keyboard mic.')
    }
    recRef.current = rec
    setListening(true)
    setStatus('Listening… speak naturally')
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
        setStatus(json.message || 'Add GEMINI_API_KEY in Vercel for image OCR, or speak/type above.')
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
      setStatus('Include an amount — e.g. "coffee for 450 via GPay"')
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

  if (!isBrowser) return null

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="lm-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} role="dialog" aria-modal="true" aria-label="Smart Add">
          <motion.div
            className="lm-sheet"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-white/[0.08] grid place-items-center text-slate-200 border-0 cursor-pointer" aria-label="Close">
                  <X size={16} />
                </button>
                <h2 className="text-base font-bold text-white">Smart Add</h2>
              </div>
              <div className="lm-seg">
                <button type="button" onClick={() => setLedger('personal')} className={`lm-seg-btn ${ledger === 'personal' ? 'is-active' : ''}`} style={{ padding: '4px 11px', fontSize: '0.73rem' }}>Personal</button>
                <button type="button" onClick={() => setLedger('business')} className={`lm-seg-btn ${ledger === 'business' ? 'is-active' : ''}`} style={{ padding: '4px 11px', fontSize: '0.73rem' }}>Business</button>
              </div>
            </div>

            <form onSubmit={submit} className="space-y-3">
              {/* HUGE full-width multi-line textarea — ZERO icon overlap, keyboard safe! */}
              {!manual && (
                <div className="space-y-2.5">
                  <textarea
                    rows={3}
                    value={text}
                    onChange={(e) => { setText(e.target.value); setAiItems(null); setAiMode('') }}
                    placeholder={'Type or speak naturally:\n"Maybe today I had a coffee for 450 rupees, paid through Google Pay"'}
                    autoFocus
                    className={`lm-textarea ${listening ? 'border-rose-400' : ''}`}
                    style={{ minHeight: 100, resize: 'none' }}
                  />

                  {/* Clean Action Toolbar BELOW textarea (no icons covering text!) */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={toggleVoice}
                        className={`lm-btn-ghost py-2 px-3 ${listening ? 'border-rose-400 text-rose-300' : ''}`}
                      >
                        {listening ? <MicOff size={16} /> : <Mic size={16} style={{ color: 'var(--lm-accent-soft)' }} />}
                        <span>{listening ? 'Stop' : 'Speak'}</span>
                      </button>
                      <button type="button" onClick={() => fileRef.current?.click()} className="lm-circle-btn" aria-label="Scan screenshot" title="Scan screenshot">
                        <Camera size={16} />
                      </button>
                      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleImagePick} />
                      <Link href="/accounts?tab=capture" onClick={onClose} className="lm-circle-btn" title="Import CSV / SMS" aria-label="Import CSV or SMS">
                        <FileSpreadsheet size={16} />
                      </Link>
                      <button type="button" onClick={openDetails} className="lm-circle-btn" title="Manual fields" aria-label="Manual fields">
                        <SlidersHorizontal size={16} />
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={saving || !hasValidPreview}
                      className="lm-btn-primary py-2 px-5"
                    >
                      <Check size={16} strokeWidth={2.6} />
                      <span>{saving ? 'Saving…' : previewItems.length > 1 ? `Save ${previewItems.length}` : 'Save'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Live Extracted Preview Cards */}
              {hasValidPreview && (
                <div className="space-y-2">
                  {previewItems.filter((i) => Number(i.amount) > 0).map((it, idx) => {
                    const cat = getCategoryById(it.category, customCats)
                    return (
                      <div key={`${it.merchant}-${it.amount}-${idx}`} className="p-3 rounded-2xl border border-[var(--lm-accent)]/40 bg-[#161d28] flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Sparkles size={13} style={{ color: 'var(--lm-accent-soft)' }} className="shrink-0" />
                            <span className="text-sm font-bold text-white truncate">{it.merchant}</span>
                            {aiMode === 'ai' && <span className="lm-badge lm-badge-accent">AI</span>}
                          </div>
                          <div className="text-xs text-slate-300 mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span>{cat?.shortLabel || it.category}</span>
                            <span>·</span>
                            <span>{PAYMENT_MODE_LABELS[it.payment_mode] || it.payment_mode?.toUpperCase()}</span>
                            <span>·</span>
                            <span>{it.dateLabel || it.date}</span>
                            {it.ledger === 'business' && <span className="lm-badge lm-badge-accent">Business</span>}
                          </div>
                        </div>
                        <div className={`text-base font-extrabold num shrink-0 ${it.tx_type === 'income' ? 'text-emerald-400' : 'text-white'}`}>
                          {it.tx_type === 'income' ? '+' : ''}{formatMoney(it.amount)}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Manual Form */}
              {manual && (
                <div className="space-y-2.5">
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
                      Exclude from daily spend limit
                    </label>
                  )}
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setManual(false)} className="lm-btn-ghost">Back to voice</button>
                    <button type="submit" disabled={saving || !form.amount} className="lm-btn-primary flex-1">
                      {saving ? 'Saving…' : 'Save payment'}
                    </button>
                  </div>
                </div>
              )}

              {!manual && (
                <div>
                  <button type="button" onClick={() => setShowTips((v) => !v)} className="text-xs text-slate-400 flex items-center gap-1 bg-transparent border-0 cursor-pointer p-0">
                    Examples <ChevronDown size={13} className={`transition-transform ${showTips ? 'rotate-180' : ''}`} />
                  </button>
                  {showTips && (
                    <div className="mt-2 p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] space-y-1">
                      {VOICE_EXAMPLES.map((ex) => (
                        <button key={ex} type="button" onClick={() => { hapticTap(); setText(ex); setAiItems(null) }} className="block w-full text-left text-xs text-slate-200 py-1 bg-transparent border-0 cursor-pointer">
                          “{ex}”
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {status && <p className="text-xs text-emerald-300 font-medium">{status}</p>}
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
