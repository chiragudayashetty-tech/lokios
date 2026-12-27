'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, CreditCard, Landmark, Upload, Webhook, Users, Check, Copy, KeyRound, ShieldCheck } from 'lucide-react'
import { useOSSlice } from '@/lib/context/OSContext'
import { useSettings } from '@/lib/hooks/useSettings'
import { createClient } from '@/lib/supabase/client'
import { formatMoney } from '@/lib/utils/money'
import { getLocalDateStr } from '@/lib/utils/dates'
import { bulkInsertBudgetExpenses } from '@/lib/utils/budget'
import { parseStatementCsv, parseMultiLineAlerts } from '@/lib/utils/statementParser'
import { ACCOUNT_TYPES, fetchMoneyExtras, nextDayOfMonth } from '@/lib/utils/accounts'
import SubscriptionsPanel from '@/components/budget/SubscriptionsPanel'

const TABS = [
  { id: 'accounts', label: 'Accounts & Cards', icon: Landmark },
  { id: 'capture', label: 'UPI & Import', icon: Upload },
  { id: 'bills', label: 'Bills & EMIs', icon: CreditCard },
  { id: 'splits', label: 'Split Bills', icon: Users },
]

export default function AccountsPage() {
  const { user } = useOSSlice('auth')
  const settings = useSettings()
  const [tab, setTab] = useState(() => {
    if (typeof window === 'undefined') return 'accounts'
    const t = new URLSearchParams(window.location.search).get('tab')
    return t && TABS.some((x) => x.id === t) ? t : 'accounts'
  })

  const [accounts, setAccounts] = useState([])
  const [splits, setSplits] = useState([])
  const [participants, setParticipants] = useState([])
  const [tokens, setTokens] = useState([])
  const [msg, setMsg] = useState('')

  // Account form
  const [accForm, setAccForm] = useState({ name: '', type: 'upi', provider: '', last4: '', balance: '', credit_limit: '', due_day: '', color: '#22c55e' })
  // Import state
  const [pasteText, setPasteText] = useState('')
  const [previewRows, setPreviewRows] = useState([])
  const [importing, setImporting] = useState(false)
  // Token state
  const [newTokenLabel, setNewTokenLabel] = useState('Phone SMS Forwarder')
  const [createdSecret, setCreatedSecret] = useState('')
  // Split bill form
  const [splitForm, setSplitForm] = useState({ title: '', total_amount: '', paid_by: 'You', people: 'You, Friend 1', date: getLocalDateStr() })

  const loadAll = useCallback(async () => {
    if (!user?.id) return
    const ex = await fetchMoneyExtras(user.id)
    setAccounts(ex.accounts || [])
    setSplits(ex.splits || [])
    setParticipants(ex.participants || [])
    const tokRes = await fetch('/api/ingest/token').then((r) => (r.ok ? r.json() : { tokens: [] })).catch(() => ({ tokens: [] }))
    setTokens(tokRes.tokens || [])
  }, [user])

  useEffect(() => {
    if (!user?.id) return
    let active = true
    Promise.all([
      fetchMoneyExtras(user.id),
      fetch('/api/ingest/token').then((r) => (r.ok ? r.json() : { tokens: [] })).catch(() => ({ tokens: [] })),
    ]).then(([ex, tokRes]) => {
      if (!active) return
      setAccounts(ex.accounts || [])
      setSplits(ex.splits || [])
      setParticipants(ex.participants || [])
      setTokens(tokRes.tokens || [])
    }).catch(() => {})
    return () => { active = false }
  }, [user])

  // --- Accounts ---
  const addAccount = async (e) => {
    e.preventDefault()
    if (!user?.id || !accForm.name.trim()) return
    const { error } = await createClient().from('accounts').insert({
      user_id: user.id,
      name: accForm.name.trim(),
      type: accForm.type,
      provider: accForm.provider.trim() || null,
      last4: accForm.last4.trim().slice(-4) || null,
      balance: Number(accForm.balance) || 0,
      credit_limit: accForm.type === 'credit_card' && accForm.credit_limit ? Number(accForm.credit_limit) : null,
      due_day: accForm.type === 'credit_card' && accForm.due_day ? Number(accForm.due_day) : null,
      color: accForm.color || '#22c55e',
    })
    if (error) { setMsg(error.message); return }
    setAccForm({ name: '', type: 'upi', provider: '', last4: '', balance: '', credit_limit: '', due_day: '', color: '#22c55e' })
    setMsg('Account saved.')
    loadAll()
  }

  const removeAccount = async (id) => {
    if (!confirm('Remove this account?')) return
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

  // --- Statement & SMS Import ---
  const handleCsvFile = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const parsed = parseStatementCsv(String(reader.result || ''))
      setPreviewRows(parsed)
      setMsg(parsed.length ? `Parsed ${parsed.length} transactions from ${file.name}. Review and click Import.` : 'No valid transactions detected — check CSV headers.')
    }
    reader.readAsText(file)
  }

  const parsePasted = () => {
    if (!pasteText.trim()) return
    const isCsv = pasteText.includes(',') && pasteText.split('\n').length >= 2 && /date|debit|credit|amount/i.test(pasteText.split('\n')[0])
    const rows = isCsv ? parseStatementCsv(pasteText) : parseMultiLineAlerts(pasteText)
    setPreviewRows(rows)
    setMsg(rows.length ? `Found ${rows.length} transactions ready to import.` : 'Could not detect transactions — paste CSV or bank SMS alerts with Rs./INR amounts.')
  }

  const doImport = async () => {
    const chosen = previewRows.filter((r) => r.selected)
    if (!chosen.length || !user?.id) return
    setImporting(true)
    const res = await bulkInsertBudgetExpenses(user.id, chosen)
    setImporting(false)
    setPreviewRows([])
    setPasteText('')
    setMsg(`Imported ${res.inserted} transactions (${res.skipped} duplicates/skipped).`)
    window.dispatchEvent(new CustomEvent('lokios:money-changed'))
  }

  // --- Webhook Tokens ---
  const createToken = async () => {
    const res = await fetch('/api/ingest/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: newTokenLabel || 'Phone SMS Forwarder' }),
    })
    const json = await res.json()
    if (json.secret) {
      setCreatedSecret(json.secret)
      setMsg('Copy your token now — it is only shown once.')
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

  // --- Split Bills ---
  const createSplit = async (e) => {
    e.preventDefault()
    const total = Number(splitForm.total_amount)
    const names = splitForm.people.split(',').map((s) => s.trim()).filter(Boolean)
    if (!splitForm.title.trim() || !(total > 0) || names.length < 2) {
      setMsg('Enter title, amount, and at least 2 people separated by commas.')
      return
    }
    const sb = createClient()
    const { data: bill, error } = await sb.from('split_bills').insert({
      user_id: user.id,
      title: splitForm.title.trim(),
      total_amount: total,
      paid_by: splitForm.paid_by.trim() || 'You',
      date: splitForm.date || getLocalDateStr(),
      settled: false,
    }).select().single()
    if (error || !bill) { setMsg(error?.message || 'Could not create split'); return }

    const share = Number((total / names.length).toFixed(2))
    await sb.from('split_participants').insert(names.map((name) => ({
      user_id: user.id,
      split_id: bill.id,
      name,
      share_amount: share,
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

  const webhookUrl = typeof window !== 'undefined' ? `${window.location.origin}/api/ingest/upi` : 'https://your-lokios-app.vercel.app/api/ingest/upi'

  return (
    <div className="page-container space-y-5">
      <header>
        <h1 className="text-2xl font-extrabold text-white tracking-tight">Accounts & Connect</h1>
        <p className="text-xs text-zinc-400">UPIs, banks, credit cards, statement imports, SMS webhook, bills & splits</p>
      </header>

      <div className="lm-scroll-x">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" onClick={() => { setTab(id); setMsg('') }} className={`lm-chip ${tab === id ? 'is-active' : ''}`}>
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>

      {msg && <p className="text-xs px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-amber-200">{msg}</p>}

      {/* ACCOUNTS & CREDIT CARDS */}
      {tab === 'accounts' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="lm-card py-3 px-4"><div className="text-[11px] text-zinc-400">Balances</div><div className="text-lg font-extrabold text-emerald-400 num">{formatMoney(totals.assets)}</div></div>
            <div className="lm-card py-3 px-4"><div className="text-[11px] text-zinc-400">Card dues</div><div className="text-lg font-extrabold text-rose-400 num">{formatMoney(totals.cardDebt)}</div></div>
            <div className="lm-card py-3 px-4"><div className="text-[11px] text-zinc-400">Net</div><div className="text-lg font-extrabold text-white num">{formatMoney(totals.net)}</div></div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {accounts.map((a) => {
              const isCard = a.type === 'credit_card'
              const lim = Number(a.credit_limit) || 0
              const util = isCard && lim > 0 ? Math.min(100, Math.round((Math.abs(Number(a.balance) || 0) / lim) * 100)) : 0
              const due = isCard && a.due_day ? nextDayOfMonth(a.due_day) : null
              return (
                <div key={a.id} className="lm-card space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: a.color || 'var(--lm-accent)' }} />
                        <span className="text-sm font-bold text-white">{a.name}</span>
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5 uppercase">
                        {a.type.replace('_', ' ')}{a.provider ? ` · ${a.provider}` : ''}{a.last4 ? ` · •${a.last4}` : ''}
                      </div>
                    </div>
                    <button type="button" onClick={() => removeAccount(a.id)} className="text-zinc-500 hover:text-rose-400 bg-transparent border-0 cursor-pointer" aria-label="Delete account">
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="text-xl font-extrabold text-white num">{formatMoney(a.balance)}</div>
                  {isCard && lim > 0 && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className={util >= 30 ? 'text-amber-300 font-semibold' : 'text-zinc-400'}>{util}% used of {formatMoney(lim)}</span>
                        {due && <span className="text-zinc-400">Due {due.date} ({due.daysLeft}d)</span>}
                      </div>
                      <div className="lm-track" style={{ height: 5 }}>
                        <div className={`lm-fill ${util >= 70 ? 'lm-fill-danger' : util >= 30 ? 'lm-fill-warn' : ''}`} style={{ width: `${Math.max(2, util)}%` }} />
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          <form onSubmit={addAccount} className="lm-card space-y-2.5">
            <h2 className="text-sm font-bold text-white">Add account, UPI app, or credit card</h2>
            <div className="grid sm:grid-cols-2 gap-2">
              <input className="lm-input" placeholder="Name (e.g. GPay HDFC, Amazon Pay ICICI)" value={accForm.name} onChange={(e) => setAccForm((f) => ({ ...f, name: e.target.value }))} />
              <select className="lm-select" value={accForm.type} onChange={(e) => setAccForm((f) => ({ ...f, type: e.target.value }))}>
                {ACCOUNT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label} — {t.hint}</option>)}
              </select>
              <input className="lm-input" placeholder="Provider (HDFC, GPay, PhonePe…)" value={accForm.provider} onChange={(e) => setAccForm((f) => ({ ...f, provider: e.target.value }))} />
              <input className="lm-input num" placeholder="Last 4 digits (optional)" maxLength={4} value={accForm.last4} onChange={(e) => setAccForm((f) => ({ ...f, last4: e.target.value }))} />
              <input className="lm-input num" type="number" step="0.01" placeholder={accForm.type === 'credit_card' ? 'Current due ₹' : 'Current balance ₹'} value={accForm.balance} onChange={(e) => setAccForm((f) => ({ ...f, balance: e.target.value }))} />
              <input className="lm-input" type="color" value={accForm.color} onChange={(e) => setAccForm((f) => ({ ...f, color: e.target.value }))} title="Color" />
            </div>
            {accForm.type === 'credit_card' && (
              <div className="grid grid-cols-2 gap-2">
                <input className="lm-input num" type="number" placeholder="Credit limit ₹" value={accForm.credit_limit} onChange={(e) => setAccForm((f) => ({ ...f, credit_limit: e.target.value }))} />
                <input className="lm-input num" type="number" min="1" max="31" placeholder="Bill due day (1-31)" value={accForm.due_day} onChange={(e) => setAccForm((f) => ({ ...f, due_day: e.target.value }))} />
              </div>
            )}
            <button type="submit" className="lm-btn-primary"><Plus size={15} /> Save account</button>
          </form>
        </div>
      )}

      {/* UPI & STATEMENT CAPTURE */}
      {tab === 'capture' && (
        <div className="space-y-4">
          {/* Privacy Honesty Card */}
          <div className="lm-card lm-card-accent flex items-start gap-3">
            <ShieldCheck size={20} style={{ color: 'var(--lm-accent-soft)' }} className="shrink-0 mt-0.5" />
            <div className="text-xs text-zinc-300 space-y-1">
              <div className="font-bold text-white">No bank passwords required</div>
              <p className="text-zinc-400">Import bank/UPI CSV statements, paste SMS alerts directly, or connect an Android SMS-forwarder / iOS Shortcut to your private webhook below. Everything deduplicates automatically by UTR / reference ID.</p>
            </div>
          </div>

          {/* Bulk CSV & SMS Alert Import */}
          <section className="lm-card space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-sm font-bold text-white">Bulk Statement & SMS Import</h2>
              <label className="lm-btn-ghost cursor-pointer">
                <Upload size={14} /> Upload CSV / TXT
                <input type="file" accept=".csv,.txt" className="hidden" onChange={handleCsvFile} />
              </label>
            </div>
            <textarea
              className="lm-input min-h-[110px] text-xs font-mono"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'Paste bank CSV rows OR Indian UPI/bank SMS alerts:\nRs.450.00 debited from A/C XX1234 to SWIGGY UPI/DR/4235123456 on 26-12-2026\nINR 25,000.00 credited to A/C XX1234 by NEFT Salary'}
            />
            <div className="flex gap-2">
              <button type="button" onClick={parsePasted} className="lm-btn-primary">Preview transactions</button>
              {previewRows.length > 0 && (
                <button type="button" disabled={importing} onClick={doImport} className="lm-btn-ghost">
                  {importing ? 'Importing…' : `Import ${previewRows.filter((r) => r.selected).length} selected`}
                </button>
              )}
            </div>

            {previewRows.length > 0 && (
              <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.06] border-t border-white/[0.08] pt-2">
                {previewRows.map((r, i) => (
                  <label key={r.id + i} className="flex items-center gap-3 py-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={r.selected}
                      onChange={() => setPreviewRows((prev) => prev.map((x, idx) => (idx === i ? { ...x, selected: !x.selected } : x)))}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-white font-semibold truncate">{r.merchant}</div>
                      <div className="text-[10px] text-zinc-400">{r.date} · {r.category} · {r.payment_mode}</div>
                    </div>
                    <span className={`font-bold num ${r.tx_type === 'income' ? 'text-emerald-400' : 'text-white'}`}>
                      {r.tx_type === 'income' ? '+' : ''}{formatMoney(r.amount)}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </section>

          {/* Live SMS/UPI Webhook */}
          <section className="lm-card space-y-3">
            <div className="flex items-center gap-2">
              <Webhook size={16} style={{ color: 'var(--lm-accent-soft)' }} />
              <h2 className="text-sm font-bold text-white">Real-time UPI / SMS Webhook</h2>
            </div>
            <p className="text-xs text-zinc-400">Point an Android SMS Forwarder / MacroDroid rule or iOS Shortcut at this endpoint. Tokens are stored hashed (SHA-256) and can be revoked anytime.</p>

            <div className="p-3 rounded-xl bg-black/50 border border-white/[0.08] text-[11px] font-mono text-zinc-300 overflow-x-auto">
              POST {webhookUrl}<br />
              Header: Authorization: Bearer &lt;YOUR_TOKEN&gt;<br />
              Body: &#123;&quot;sms&quot;: &quot;Rs.340 debited to Blue Tokai UPI/DR/123456&quot;&#125;
            </div>

            {createdSecret && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2">
                <code className="text-xs text-emerald-300 break-all">{createdSecret}</code>
                <button type="button" onClick={() => { navigator.clipboard?.writeText(createdSecret); setMsg('Token copied!') }} className="lm-btn-ghost shrink-0">
                  <Copy size={13} /> Copy
                </button>
              </div>
            )}

            <div className="flex gap-2">
              <input className="lm-input" value={newTokenLabel} onChange={(e) => setNewTokenLabel(e.target.value)} placeholder="Label (e.g. iPhone Shortcut)" />
              <button type="button" onClick={createToken} className="lm-btn-primary shrink-0"><KeyRound size={14} /> New token</button>
            </div>

            {tokens.length > 0 && (
              <div className="divide-y divide-white/[0.06]">
                {tokens.map((t) => (
                  <div key={t.id} className="py-2 flex items-center justify-between text-xs">
                    <div>
                      <div className="text-white font-semibold">{t.label} <span className="text-zinc-500 font-mono ml-1">{t.token_prefix}</span></div>
                      <div className="text-[10px] text-zinc-500">Last used: {t.last_used_at ? new Date(t.last_used_at).toLocaleString('en-IN') : 'never'}</div>
                    </div>
                    <button type="button" onClick={() => revokeToken(t.id)} className="text-rose-400 bg-transparent border-0 cursor-pointer text-xs">Revoke</button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Account Aggregator slot */}
          <section className="lm-card space-y-1">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">RBI Account Aggregator (Setu / Finvu)</h3>
              <span className="lm-badge">Optional</span>
            </div>
            <p className="text-xs text-zinc-400">Direct bank-feed consent linking requires an RBI-licensed AA FIU subscription & credentials. When you add Setu/Finvu keys, transactions can route straight into the same deduplicated ledger above.</p>
          </section>
        </div>
      )}

      {/* SUBSCRIPTIONS & EMIS */}
      {tab === 'bills' && (
        <div className="space-y-6">
          <div>
            <h2 className="text-sm font-bold text-zinc-300 mb-2">Personal Subscriptions, Bills & EMIs</h2>
            <SubscriptionsPanel userId={user?.id} scope="personal" billsLimit={settings.monthlyBills} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-zinc-300 mb-2">Business Subscriptions</h2>
            <SubscriptionsPanel userId={user?.id} scope="business" />
          </div>
        </div>
      )}

      {/* SPLIT BILLS */}
      {tab === 'splits' && (
        <div className="space-y-4">
          <form onSubmit={createSplit} className="lm-card space-y-2.5">
            <h2 className="text-sm font-bold text-white">New split bill</h2>
            <div className="grid sm:grid-cols-2 gap-2">
              <input className="lm-input" placeholder="Title (e.g. Kopparige hills trip)" value={splitForm.title} onChange={(e) => setSplitForm((f) => ({ ...f, title: e.target.value }))} />
              <input className="lm-input num" type="number" step="0.01" placeholder="Total amount ₹" value={splitForm.total_amount} onChange={(e) => setSplitForm((f) => ({ ...f, total_amount: e.target.value }))} />
              <input className="lm-input" placeholder="Who paid? (default: You)" value={splitForm.paid_by} onChange={(e) => setSplitForm((f) => ({ ...f, paid_by: e.target.value }))} />
              <input className="lm-input" type="date" value={splitForm.date} onChange={(e) => setSplitForm((f) => ({ ...f, date: e.target.value }))} />
            </div>
            <input className="lm-input" placeholder="People (comma separated): You, Rahul, Amit" value={splitForm.people} onChange={(e) => setSplitForm((f) => ({ ...f, people: e.target.value }))} />
            <button type="submit" className="lm-btn-primary"><Plus size={15} /> Split equally</button>
          </form>

          <div className="space-y-3">
            {splits.length === 0 && <div className="lm-card text-xs text-zinc-500 text-center py-8">No split bills yet.</div>}
            {splits.map((b) => {
              const people = participants.filter((p) => p.split_id === b.id)
              const allSettled = people.length > 0 && people.every((p) => p.settled)
              return (
                <div key={b.id} className="lm-card space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">{b.title}</span>
                        {allSettled && <span className="lm-badge lm-badge-accent">Settled</span>}
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">{b.date} · Paid by {b.paid_by}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-extrabold text-white num">{formatMoney(b.total_amount)}</span>
                      <button type="button" onClick={() => deleteSplit(b.id)} className="text-zinc-500 hover:text-rose-400 bg-transparent border-0 cursor-pointer" aria-label="Delete split"><Trash2 size={14} /></button>
                    </div>
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {people.map((p) => (
                      <div key={p.id} className="py-2 flex items-center justify-between text-xs">
                        <span className={p.settled ? 'text-zinc-500 line-through' : 'text-zinc-200 font-medium'}>
                          {p.name} · {formatMoney(p.share_amount)}
                        </span>
                        <button type="button" onClick={() => toggleParticipantSettled(p)} className={`lm-chip ${p.settled ? 'is-active' : ''}`} style={{ padding: '4px 10px', fontSize: '0.7rem' }}>
                          {p.settled ? <><Check size={11} /> Settled</> : 'Mark paid'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
