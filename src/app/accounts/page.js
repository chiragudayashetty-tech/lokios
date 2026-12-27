'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Plus, Trash2, CreditCard, Landmark, Smartphone, Users, Check, Copy, KeyRound, Bell, Upload, Zap, Activity, RefreshCw, ArrowUpRight } from 'lucide-react'
import { useOSSlice } from '@/lib/context/OSContext'
import { useSettings } from '@/lib/hooks/useSettings'
import { createClient } from '@/lib/supabase/client'
import { formatMoney } from '@/lib/utils/money'
import { getLocalDateStr } from '@/lib/utils/dates'
import { bulkInsertBudgetExpenses, fetchBudgetLogs } from '@/lib/utils/budget'
import { parseStatementCsv, parseMultiLineAlerts } from '@/lib/utils/statementParser'
import { ACCOUNT_TYPES, fetchMoneyExtras, formatPaymentMode, nextDayOfMonth } from '@/lib/utils/accounts'
import { cleanDesc, isIncome } from '@/lib/utils/moneyAnalytics'
import SubscriptionsPanel from '@/components/budget/SubscriptionsPanel'

const TABS = [
  { id: 'accounts', label: 'Cards & Wallets', icon: Landmark },
  { id: 'bills', label: 'Bills & EMIs', icon: CreditCard },
  { id: 'splits', label: 'Splits', icon: Users },
  { id: 'automations', label: 'Automations', icon: Smartphone },
]

function relTime(iso) {
  if (!iso) return 'Never'
  const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (diffMin < 1) return 'Just now'
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

export default function AccountsPage() {
  const { user } = useOSSlice('auth')
  const settings = useSettings()
  const [tab, setTab] = useState(() => {
    if (typeof window === 'undefined') return 'accounts'
    const t = new URLSearchParams(window.location.search).get('tab')
    if (t === 'capture') return 'automations'
    return t && TABS.some((x) => x.id === t) ? t : 'accounts'
  })

  const [accounts, setAccounts] = useState([])
  const [splits, setSplits] = useState([])
  const [participants, setParticipants] = useState([])
  const [tokens, setTokens] = useState([])
  const [webhookLogs, setWebhookLogs] = useState([])
  const [health, setHealth] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const [msg, setMsg] = useState('')
  const [notifPerm, setNotifPerm] = useState(() => (typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'))

  const [accForm, setAccForm] = useState({ name: '', type: 'upi', provider: '', last4: '', balance: '', credit_limit: '', due_day: '', color: '#34d399' })
  const [pasteText, setPasteText] = useState('')
  const [previewRows, setPreviewRows] = useState([])
  const [importing, setImporting] = useState(false)
  const [newTokenLabel, setNewTokenLabel] = useState('iPhone Back Tap')
  const [createdSecret, setCreatedSecret] = useState('')
  const [splitForm, setSplitForm] = useState({ title: '', total_amount: '', paid_by: 'You', people: 'You, Friend 1', date: getLocalDateStr() })

  const loadAll = useCallback(async () => {
    if (!user?.id) return
    setRefreshing(true)
    try {
      const [ex, tokRes, bLogs, hRes] = await Promise.all([
        fetchMoneyExtras(user.id),
        fetch('/api/ingest/token').then((r) => (r.ok ? r.json() : { tokens: [] })).catch(() => ({ tokens: [] })),
        fetchBudgetLogs(user.id),
        fetch('/api/health', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ])
      setAccounts(ex.accounts || [])
      setSplits(ex.splits || [])
      setParticipants(ex.participants || [])
      setTokens(tokRes.tokens || [])
      setWebhookLogs((bLogs || []).filter((r) => r.source === 'razorpay_webhook' || r.source === 'sms_webhook'))
      setHealth(hRes)
    } finally {
      setRefreshing(false)
    }
  }, [user])

  useEffect(() => {
    if (!user?.id) return
    let active = true
    Promise.all([
      fetchMoneyExtras(user.id),
      fetch('/api/ingest/token').then((r) => (r.ok ? r.json() : { tokens: [] })).catch(() => ({ tokens: [] })),
      fetchBudgetLogs(user.id),
      fetch('/api/health', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([ex, tokRes, bLogs, hRes]) => {
      if (!active) return
      setAccounts(ex.accounts || [])
      setSplits(ex.splits || [])
      setParticipants(ex.participants || [])
      setTokens(tokRes.tokens || [])
      setWebhookLogs((bLogs || []).filter((r) => r.source === 'razorpay_webhook' || r.source === 'sms_webhook'))
      setHealth(hRes)
    }).catch(() => {})
    return () => { active = false }
  }, [user])

  useEffect(() => {
    const h = () => loadAll()
    window.addEventListener('lokios:money-changed', h)
    return () => window.removeEventListener('lokios:money-changed', h)
  }, [loadAll])

  const copy = (txt, label = 'Copied!') => {
    navigator.clipboard?.writeText(txt)
    setMsg(label)
  }

  const askNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setMsg('Browser notifications are not supported here. Add LokiOS to Home Screen on iPhone (iOS 16.4+) first.')
      return
    }
    const res = await Notification.requestPermission()
    setNotifPerm(res)
    if (res === 'granted') {
      new Notification('LokiOS Alerts Enabled', { body: 'You will get confirmations & bill reminders here.' })
      setMsg('Notifications enabled!')
    } else {
      setMsg('Permission denied — enable it in iPhone Settings → Notifications → LokiOS.')
    }
  }

  const createToken = async () => {
    const res = await fetch('/api/ingest/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: newTokenLabel || 'iPhone Back Tap' }),
    })
    const json = await res.json()
    if (json.secret) {
      setCreatedSecret(json.secret)
      setMsg('Token created! Copy it now — it is only shown once.')
      loadAll()
    } else {
      setMsg(json.error || 'Could not create token.')
    }
  }

  const revokeToken = async (id) => {
    if (!confirm('Revoke this webhook token?')) return
    await fetch(`/api/ingest/token?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    loadAll()
  }

  const handleCsvFile = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const parsed = parseStatementCsv(String(reader.result || ''))
      setPreviewRows(parsed)
      setMsg(parsed.length ? `Parsed ${parsed.length} rows from ${file.name}.` : 'No valid transactions found.')
    }
    reader.readAsText(file)
  }

  const parsePasted = () => {
    if (!pasteText.trim()) return
    const isCsv = pasteText.includes(',') && pasteText.split('\n').length >= 2 && /date|debit|credit|amount/i.test(pasteText.split('\n')[0])
    const rows = isCsv ? parseStatementCsv(pasteText) : parseMultiLineAlerts(pasteText)
    setPreviewRows(rows)
    setMsg(rows.length ? `Found ${rows.length} transactions ready.` : 'Could not detect transactions.')
  }

  const doImport = async () => {
    const chosen = previewRows.filter((r) => r.selected)
    if (!chosen.length || !user?.id) return
    setImporting(true)
    const res = await bulkInsertBudgetExpenses(user.id, chosen)
    setImporting(false)
    setPreviewRows([])
    setPasteText('')
    setMsg(`Imported ${res.inserted} (${res.skipped} skipped/duplicates).`)
    window.dispatchEvent(new CustomEvent('lokios:money-changed'))
  }

  const addAccount = async (e) => {
    e.preventDefault()
    if (!user?.id || !accForm.name.trim()) return
    const { error } = await createClient().from('accounts').insert({
      user_id: user.id, name: accForm.name.trim(), type: accForm.type,
      provider: accForm.provider.trim() || null, last4: accForm.last4.trim().slice(-4) || null,
      balance: Number(accForm.balance) || 0,
      credit_limit: accForm.type === 'credit_card' && accForm.credit_limit ? Number(accForm.credit_limit) : null,
      due_day: accForm.type === 'credit_card' && accForm.due_day ? Number(accForm.due_day) : null,
      color: accForm.color || '#34d399',
    })
    if (error) { setMsg(error.message); return }
    setAccForm({ name: '', type: 'upi', provider: '', last4: '', balance: '', credit_limit: '', due_day: '', color: '#34d399' })
    setMsg('Saved.')
    loadAll()
  }

  const removeAccount = async (id) => {
    if (!confirm('Remove this card/wallet?')) return
    await createClient().from('accounts').delete().eq('id', id).eq('user_id', user.id)
    loadAll()
  }

  const totals = useMemo(() => {
    let assets = 0, cardDebt = 0
    for (const a of accounts) {
      if (a.type === 'credit_card') cardDebt += Math.abs(Number(a.balance) || 0)
      else assets += Number(a.balance) || 0
    }
    return { assets, cardDebt, net: assets - cardDebt }
  }, [accounts])

  const createSplit = async (e) => {
    e.preventDefault()
    const total = Number(splitForm.total_amount)
    const names = splitForm.people.split(',').map((s) => s.trim()).filter(Boolean)
    if (!splitForm.title.trim() || !(total > 0) || names.length < 2) {
      setMsg('Enter title, amount, and at least 2 names.')
      return
    }
    const sb = createClient()
    const { data: bill, error } = await sb.from('split_bills').insert({
      user_id: user.id, title: splitForm.title.trim(), total_amount: total,
      paid_by: splitForm.paid_by.trim() || 'You', date: splitForm.date || getLocalDateStr(), settled: false,
    }).select().single()
    if (error || !bill) { setMsg(error?.message || 'Error'); return }
    const share = Number((total / names.length).toFixed(2))
    await sb.from('split_participants').insert(names.map((name) => ({
      user_id: user.id, split_id: bill.id, name, share_amount: share,
      paid_amount: name.toLowerCase() === (splitForm.paid_by || 'you').trim().toLowerCase() ? total : 0,
      settled: name.toLowerCase() === (splitForm.paid_by || 'you').trim().toLowerCase(),
    })))
    setSplitForm({ title: '', total_amount: '', paid_by: 'You', people: 'You, Friend 1', date: getLocalDateStr() })
    setMsg('Split bill created.')
    loadAll()
  }

  const toggleParticipantSettled = async (p) => {
    await createClient().from('split_participants').update({ settled: !p.settled }).eq('id', p.id).eq('user_id', user.id)
    loadAll()
  }

  const deleteSplit = async (id) => {
    if (!confirm('Delete this split bill?')) return
    await createClient().from('split_bills').delete().eq('id', id).eq('user_id', user.id)
    loadAll()
  }

  const webhookStats = useMemo(() => {
    const thisMonth = getLocalDateStr().slice(0, 7)
    let rzpTotal = 0, rzpCount = 0, rzpMonth = 0, hookCount = 0
    for (const r of webhookLogs) {
      const amt = Number(r.amount) || 0
      if (r.source === 'razorpay_webhook') {
        rzpTotal += amt
        rzpCount += 1
        if (String(r.date || '').startsWith(thisMonth)) rzpMonth += amt
      } else {
        hookCount += 1
      }
    }
    const lastTokenUse = tokens.map((t) => t.last_used_at).filter(Boolean).sort().reverse()[0] || null
    return {
      rzpTotal: Math.round(rzpTotal),
      rzpCount,
      rzpMonth: Math.round(rzpMonth),
      hookCount,
      totalEvents: webhookLogs.length,
      lastTokenUse,
    }
  }, [webhookLogs, tokens])

  const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://lokios.vercel.app'
  const upiWebhook = `${baseUrl}/api/ingest/upi`
  const rzpWebhook = `${baseUrl}/api/ingest/razorpay`
  const quickLink = `${baseUrl}/budget?add=1`

  return (
    <div className="page-container space-y-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-extrabold text-white tracking-tight">Money &amp; Accounts</h1>
        <button type="button" onClick={askNotificationPermission} className={`lm-chip ${notifPerm === 'granted' ? 'is-active' : ''}`}>
          <Bell size={12} /> {notifPerm === 'granted' ? 'Alerts on' : 'Enable alerts'}
        </button>
      </header>

      <div className="lm-scroll-x">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" onClick={() => { setTab(id); setMsg('') }} className={`lm-chip ${tab === id ? 'is-active' : ''}`}>
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>

      {msg && <p className="text-xs px-3 py-2 rounded-xl bg-white/[0.07] border border-white/[0.12] text-emerald-300">{msg}</p>}

      {/* AUTOMATIONS: Live Dashboard + iPhone Back Tap + Razorpay + Webhook + CSV Paste */}
      {tab === 'automations' && (
        <div className="space-y-3.5">
          {/* 0. Live Webhook & Revenue Dashboard */}
          <section className="lm-card lm-card-accent space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Activity size={16} style={{ color: 'var(--lm-accent-soft)' }} className="shrink-0" />
                <h2 className="text-sm font-bold text-white truncate">Webhook &amp; Revenue Dashboard</h2>
              </div>
              <button type="button" onClick={loadAll} disabled={refreshing} className="lm-circle-btn" style={{ width: 32, height: 32 }} aria-label="Refresh webhook data" title="Refresh">
                <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              </button>
            </div>

            {/* Live Status Pills */}
            <div className="flex flex-wrap gap-1.5">
              <span className={`lm-badge ${health?.env?.razorpay_configured ? 'lm-badge-accent' : 'lm-badge-warn'}`}>
                Razorpay: {health == null ? 'Checking…' : health?.env?.razorpay_configured ? 'Ready' : 'Secret missing in Vercel'}
              </span>
              <span className={`lm-badge ${tokens.length > 0 ? 'lm-badge-accent' : ''}`}>
                Back Tap / SMS: {tokens.length} {tokens.length === 1 ? 'token' : 'tokens'}{webhookStats.lastTokenUse ? ` · ${relTime(webhookStats.lastTokenUse)}` : ''}
              </span>
            </div>

            {/* Compact 3-Stat Strip */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-black/30 border border-white/[0.06]">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Razorpay</div>
                <div className="text-sm font-extrabold text-emerald-400 num">{formatMoney(webhookStats.rzpTotal)}</div>
                <div className="text-[10px] text-slate-400">{webhookStats.rzpCount} paid</div>
              </div>
              <div className="p-2.5 rounded-xl bg-black/30 border border-white/[0.06]">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">This Month</div>
                <div className="text-sm font-extrabold text-white num">{formatMoney(webhookStats.rzpMonth)}</div>
                <div className="text-[10px] text-slate-400">revenue</div>
              </div>
              <div className="p-2.5 rounded-xl bg-black/30 border border-white/[0.06]">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Shortcut</div>
                <div className="text-sm font-extrabold text-white num">{webhookStats.hookCount}</div>
                <div className="text-[10px] text-slate-400">auto-logged</div>
              </div>
            </div>

            {/* Recent Captured Webhook Events */}
            {webhookLogs.length === 0 ? (
              <p className="text-xs text-slate-300 bg-black/25 border border-white/[0.06] rounded-xl p-3">
                No webhook events received yet. Once Razorpay sends a payment or you run your iPhone Back Tap shortcut, every captured transaction shows up live right here.
              </p>
            ) : (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-400 px-0.5">
                  <span>Recent captured events</span>
                  <Link href="/history?ledger=business" className="text-xs font-semibold flex items-center gap-0.5 no-underline" style={{ color: 'var(--lm-accent-soft)' }}>
                    All <ArrowUpRight size={12} />
                  </Link>
                </div>
                <div className="divide-y divide-white/[0.06]">
                  {webhookLogs.slice(0, 8).map((r) => {
                    const inc = isIncome(r)
                    const isRzp = r.source === 'razorpay_webhook'
                    return (
                      <div key={r.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="text-white font-semibold truncate">{cleanDesc(r) || (isRzp ? 'Razorpay payment' : 'Webhook entry')}</div>
                          <div className="text-[10px] text-slate-400 flex items-center gap-1.5 truncate">
                            <span className={`lm-badge ${isRzp ? 'lm-badge-accent' : ''}`}>{isRzp ? 'Razorpay' : 'Shortcut/SMS'}</span>
                            <span>{r.date}</span>
                            {r.payment_mode && <span>· {formatPaymentMode(r.payment_mode)}</span>}
                          </div>
                        </div>
                        <span className={`font-bold num shrink-0 ${inc ? 'text-emerald-400' : 'text-white'}`}>
                          {inc ? '+' : ''}{formatMoney(r.amount)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </section>

          {/* 1. iPhone Back Tap Shortcut */}
          <section className="lm-card space-y-3">
            <div className="flex items-center gap-2">
              <Smartphone size={17} style={{ color: 'var(--lm-accent-soft)' }} />
              <h2 className="text-sm font-bold text-white">iPhone Double-Tap (Back Tap) Quick Add</h2>
            </div>
            <p className="text-xs text-slate-300">Double-tap the back of your iPhone → a pop-up box opens → speak or type <span className="text-white font-semibold">&ldquo;coffee 450 gpay&rdquo;</span> → saved automatically without even opening LokiOS.</p>
            <ol className="text-xs text-slate-300 space-y-1.5 list-decimal pl-4">
              <li>Create a token below and copy it.</li>
              <li>In iPhone <b className="text-white">Shortcuts</b>: add <b className="text-white">List</b> (<code className="text-emerald-300">Personal</code>, <code className="text-emerald-300">Business</code>) → <b className="text-white">Choose from List</b>.</li>
              <li>Add <b className="text-white">Ask for Number</b> (<code className="text-emerald-300">How much?</code>) and <b className="text-white">Ask for Text</b> (<code className="text-emerald-300">On what?</code>).</li>
              <li>Add <b className="text-white">Get Contents of URL</b> → <b className="text-white">POST</b> with URL, Header &amp; JSON Body below, then <b className="text-white">Show Notification</b>.</li>
              <li>Bind it under <b className="text-white">Settings → Accessibility → Touch → Back Tap → Double Tap</b>.</li>
            </ol>

            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => copy(upiWebhook, 'Webhook URL copied!')} className="lm-btn-ghost text-xs"><Copy size={13} /> Copy URL</button>
              <button type="button" onClick={() => copy(quickLink, 'Deep link copied!')} className="lm-btn-ghost text-xs"><Copy size={13} /> Copy ?add=1 link</button>
            </div>
            <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.08] text-[11px] font-mono text-slate-300 break-all space-y-1">
              <div><b className="text-white">URL:</b> {upiWebhook}</div>
              <div><b className="text-white">Header:</b> Authorization: Bearer YOUR_TOKEN</div>
              <div><b className="text-white">Body (JSON):</b> &#123;&quot;ledger&quot;: [Chosen Item], &quot;amount&quot;: [How much], &quot;merchant&quot;: [On what]&#125;</div>
            </div>

            {createdSecret && (
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 flex items-center justify-between gap-2">
                <code className="text-xs text-emerald-300 break-all">{createdSecret}</code>
                <button type="button" onClick={() => copy(createdSecret, 'Token copied!')} className="lm-btn-ghost shrink-0 py-1 px-2.5"><Copy size={12} /> Copy</button>
              </div>
            )}

            <div className="flex gap-2">
              <input className="lm-input" value={newTokenLabel} onChange={(e) => setNewTokenLabel(e.target.value)} placeholder="Token name" />
              <button type="button" onClick={createToken} className="lm-btn-primary shrink-0"><KeyRound size={14} /> Token</button>
            </div>
            {tokens.length > 0 && (
              <div className="divide-y divide-white/[0.06]">
                {tokens.map((t) => (
                  <div key={t.id} className="py-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-300 truncate">{t.label} <span className="text-slate-500 font-mono">{t.token_prefix}</span></span>
                    <button type="button" onClick={() => revokeToken(t.id)} className="text-rose-400 bg-transparent border-0 cursor-pointer text-xs">Revoke</button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Razorpay Auto-Tracking for Business Enrollments */}
          <section className="lm-card space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap size={16} style={{ color: 'var(--lm-accent-soft)' }} />
                <h2 className="text-sm font-bold text-white">Razorpay Revenue Auto-Track</h2>
              </div>
              <span className="lm-badge lm-badge-accent">Live endpoint</span>
            </div>
            <p className="text-xs text-slate-300">Every time someone enrolls via Razorpay, LokiOS automatically logs the ₹ amount as <b className="text-white">Business Income</b> (deduplicated by payment ID).</p>
            <ol className="text-xs text-slate-300 space-y-1 list-decimal pl-4">
              <li>Razorpay Dashboard → <b className="text-white">Settings → Webhooks → Add New Webhook</b>.</li>
              <li>Paste the webhook URL below &amp; pick events: <code className="text-emerald-300">payment.captured</code> and <code className="text-emerald-300">order.paid</code>.</li>
              <li>Set a secret in Razorpay and add it in Vercel as <code className="text-emerald-300">RAZORPAY_WEBHOOK_SECRET</code>.</li>
            </ol>
            <div className="flex items-center gap-2">
              <code className="flex-1 p-2 rounded-xl bg-black/45 border border-white/[0.08] text-[11px] text-slate-300 truncate">{rzpWebhook}</code>
              <button type="button" onClick={() => copy(rzpWebhook, 'Razorpay URL copied!')} className="lm-btn-ghost shrink-0 py-2 px-3"><Copy size={13} /> Copy</button>
            </div>
          </section>

          {/* 3. Confirm-before-adding Payment SMS / Wallet Shortcut */}
          <section className="lm-card space-y-2">
            <h2 className="text-sm font-bold text-white">Auto-Detect Payments (Confirm Pop-Up)</h2>
            <p className="text-xs text-slate-300">Apple blocks web apps from silently reading SMS. To get a <b className="text-white">pop-up asking &ldquo;Add to LokiOS?&rdquo;</b> on every bank SMS:</p>
            <ol className="text-xs text-slate-300 space-y-1 list-decimal pl-4">
              <li>iPhone <b className="text-white">Shortcuts → Automation → + → Message</b> (contains <code className="text-emerald-300">debited</code> or <code className="text-emerald-300">UPI</code>).</li>
              <li>Choose <b className="text-white">Run Immediately</b>, add <b className="text-white">Show Alert</b> (<code className="text-emerald-300">Add payment to LokiOS?</code>), then POST <code className="text-emerald-300">&#123;&quot;sms&quot;: Shortcut Input&#125;</code> to the URL above.</li>
            </ol>
          </section>

          {/* 4. Bulk CSV / SMS Paste Import */}
          <section className="lm-card space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">Import CSV / Bank SMS</h2>
              <label className="lm-btn-ghost py-1.5 px-3 text-xs cursor-pointer">
                <Upload size={13} /> CSV
                <input type="file" accept=".csv,.txt" className="hidden" onChange={handleCsvFile} />
              </label>
            </div>
            <textarea
              className="lm-textarea text-xs"
              rows={3}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'Paste CSV rows or bank SMS alerts:\nRs.450 debited to SWIGGY UPI/DR/123456'}
            />
            <div className="flex gap-2">
              <button type="button" onClick={parsePasted} className="lm-btn-primary">Preview</button>
              {previewRows.length > 0 && (
                <button type="button" disabled={importing} onClick={doImport} className="lm-btn-ghost">
                  {importing ? 'Importing…' : `Import ${previewRows.filter((r) => r.selected).length}`}
                </button>
              )}
            </div>
            {previewRows.length > 0 && (
              <div className="max-h-56 overflow-y-auto divide-y divide-white/[0.06] pt-1">
                {previewRows.map((r, i) => (
                  <label key={r.id + i} className="flex items-center gap-2.5 py-2 text-xs cursor-pointer">
                    <input type="checkbox" checked={r.selected} onChange={() => setPreviewRows((prev) => prev.map((x, idx) => (idx === i ? { ...x, selected: !x.selected } : x)))} />
                    <span className="flex-1 truncate text-white">{r.merchant} <span className="text-slate-400">· {r.date}</span></span>
                    <span className="font-bold num text-white">{formatMoney(r.amount)}</span>
                  </label>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* CARDS & WALLETS (Manual balances & credit limits) */}
      {tab === 'accounts' && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-3 gap-2">
            <div className="lm-card py-2.5 px-3 text-center"><div className="text-[10px] text-slate-400 uppercase">Balances</div><div className="text-base font-extrabold text-emerald-400 num">{formatMoney(totals.assets)}</div></div>
            <div className="lm-card py-2.5 px-3 text-center"><div className="text-[10px] text-slate-400 uppercase">Dues</div><div className="text-base font-extrabold text-rose-400 num">{formatMoney(totals.cardDebt)}</div></div>
            <div className="lm-card py-2.5 px-3 text-center"><div className="text-[10px] text-slate-400 uppercase">Net</div><div className="text-base font-extrabold text-white num">{formatMoney(totals.net)}</div></div>
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5">
            {accounts.map((a) => {
              const isCard = a.type === 'credit_card'
              const lim = Number(a.credit_limit) || 0
              const util = isCard && lim > 0 ? Math.min(100, Math.round((Math.abs(Number(a.balance) || 0) / lim) * 100)) : 0
              const due = isCard && a.due_day ? nextDayOfMonth(a.due_day) : null
              return (
                <div key={a.id} className="lm-card space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ background: a.color || 'var(--lm-accent)' }} /><span className="text-sm font-bold text-white truncate">{a.name}</span></div>
                      <div className="text-[11px] text-slate-400 uppercase">{a.type.replace('_', ' ')}{a.last4 ? ` · •${a.last4}` : ''}</div>
                    </div>
                    <button type="button" onClick={() => removeAccount(a.id)} className="text-slate-400 hover:text-rose-400 bg-transparent border-0 cursor-pointer" aria-label="Delete"><Trash2 size={14} /></button>
                  </div>
                  <div className="text-lg font-extrabold text-white num">{formatMoney(a.balance)}</div>
                  {isCard && lim > 0 && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className={util >= 30 ? 'text-amber-300' : 'text-slate-400'}>{util}% of {formatMoney(lim)}</span>
                        {due && <span className="text-slate-400">Due {due.date}</span>}
                      </div>
                      <div className="lm-track" style={{ height: 5 }}><div className={`lm-fill ${util >= 70 ? 'lm-fill-danger' : util >= 30 ? 'lm-fill-warn' : ''}`} style={{ width: `${Math.max(2, util)}%` }} /></div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          <form onSubmit={addAccount} className="lm-card space-y-2.5">
            <h2 className="text-sm font-bold text-white">Add card or wallet (optional manual balance)</h2>
            <div className="grid grid-cols-2 gap-2">
              <input className="lm-input col-span-2" placeholder="Name (e.g. GPay HDFC)" value={accForm.name} onChange={(e) => setAccForm((f) => ({ ...f, name: e.target.value }))} />
              <select className="lm-select" value={accForm.type} onChange={(e) => setAccForm((f) => ({ ...f, type: e.target.value }))}>
                {ACCOUNT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
              <input className="lm-input num" type="number" step="0.01" placeholder="Balance / due ₹" value={accForm.balance} onChange={(e) => setAccForm((f) => ({ ...f, balance: e.target.value }))} />
            </div>
            {accForm.type === 'credit_card' && (
              <div className="grid grid-cols-2 gap-2">
                <input className="lm-input num" type="number" placeholder="Credit limit ₹" value={accForm.credit_limit} onChange={(e) => setAccForm((f) => ({ ...f, credit_limit: e.target.value }))} />
                <input className="lm-input num" type="number" min="1" max="31" placeholder="Due day (1-31)" value={accForm.due_day} onChange={(e) => setAccForm((f) => ({ ...f, due_day: e.target.value }))} />
              </div>
            )}
            <button type="submit" className="lm-btn-primary w-full"><Plus size={15} /> Save</button>
          </form>
        </div>
      )}

      {/* BILLS & EMIS */}
      {tab === 'bills' && (
        <div className="space-y-4">
          <SubscriptionsPanel userId={user?.id} scope="personal" billsLimit={settings.monthlyBills} />
          <SubscriptionsPanel userId={user?.id} scope="business" />
        </div>
      )}

      {/* SPLIT BILLS */}
      {tab === 'splits' && (
        <div className="space-y-3.5">
          <form onSubmit={createSplit} className="lm-card space-y-2.5">
            <h2 className="text-sm font-bold text-white">New split bill</h2>
            <div className="grid grid-cols-2 gap-2">
              <input className="lm-input col-span-2" placeholder="Title (e.g. Trip split)" value={splitForm.title} onChange={(e) => setSplitForm((f) => ({ ...f, title: e.target.value }))} />
              <input className="lm-input num" type="number" step="0.01" placeholder="Total ₹" value={splitForm.total_amount} onChange={(e) => setSplitForm((f) => ({ ...f, total_amount: e.target.value }))} />
              <input className="lm-input" type="date" value={splitForm.date} onChange={(e) => setSplitForm((f) => ({ ...f, date: e.target.value }))} />
              <input className="lm-input col-span-2" placeholder="People (comma separated): You, Rahul" value={splitForm.people} onChange={(e) => setSplitForm((f) => ({ ...f, people: e.target.value }))} />
            </div>
            <button type="submit" className="lm-btn-primary w-full"><Plus size={15} /> Split equally</button>
          </form>
          {splits.map((b) => {
            const people = participants.filter((p) => p.split_id === b.id)
            return (
              <div key={b.id} className="lm-card space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">{b.title}</div>
                    <div className="text-[11px] text-slate-400">{b.date} · Paid by {b.paid_by}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-extrabold text-white num">{formatMoney(b.total_amount)}</span>
                    <button type="button" onClick={() => deleteSplit(b.id)} className="text-slate-400 hover:text-rose-400 bg-transparent border-0 cursor-pointer"><Trash2 size={14} /></button>
                  </div>
                </div>
                <div className="divide-y divide-white/[0.06]">
                  {people.map((p) => (
                    <div key={p.id} className="py-1.5 flex items-center justify-between text-xs">
                      <span className={p.settled ? 'text-slate-500 line-through' : 'text-slate-200'}>{p.name} · {formatMoney(p.share_amount)}</span>
                      <button type="button" onClick={() => toggleParticipantSettled(p)} className={`lm-chip ${p.settled ? 'is-active' : ''}`} style={{ padding: '4px 10px', fontSize: '0.7rem' }}>
                        {p.settled ? <><Check size={11} /> Paid</> : 'Mark paid'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
