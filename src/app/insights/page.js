'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { TrendingUp, TrendingDown, ArrowRight } from 'lucide-react'
import { useOSSlice } from '@/lib/context/OSContext'
import { useSettings } from '@/lib/hooks/useSettings'
import { getLocalDateStr } from '@/lib/utils/dates'
import { formatMoney } from '@/lib/utils/money'
import { fetchBudgetLogs } from '@/lib/utils/budget'
import { fetchBusinessExpenses } from '@/lib/utils/businessExpenses'
import { fetchMoneyExtras, upsertCategoryBudget } from '@/lib/utils/accounts'
import { buildMonthlyPace, buildCategoryBreakdown, buildSixMonthTrend, buildTopMerchants, prevMonthKey, isIncome, isTransfer } from '@/lib/utils/moneyAnalytics'

function DonutChart({ slices, total }) {
  const r = 56
  const c = 2 * Math.PI * r
  const segments = useMemo(() => slices.reduce((state, s) => {
    const len = total > 0 ? (s.amount / total) * c : 0
    return {
      offset: state.offset + len,
      items: [...state.items, { ...s, len, offset: -state.offset }],
    }
  }, { offset: 0, items: [] }).items, [slices, total, c])
  return (
    <div className="relative w-40 h-40 mx-auto">
      <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
        <circle cx="70" cy="70" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="18" />
        {segments.map((s) => (
          <circle
            key={s.id}
            cx="70"
            cy="70"
            r={r}
            fill="none"
            stroke={s.color}
            strokeWidth="18"
            strokeDasharray={`${Math.max(1, s.len - 2)} ${c}`}
            strokeDashoffset={s.offset}
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[10px] uppercase tracking-wider text-zinc-400">Total</span>
        <span className="text-lg font-extrabold text-white num">{formatMoney(total)}</span>
      </div>
    </div>
  )
}

function SemicircleGauge({ spent, budget }) {
  const pct = budget > 0 ? Math.min(1, spent / budget) : 0
  const remaining = budget - spent
  const r = 70
  const halfCirc = Math.PI * r
  const offset = halfCirc * (1 - pct)
  const color = pct >= 1 ? '#f43f5e' : pct >= 0.8 ? '#f59e0b' : 'var(--lm-accent)'
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 180 105" className="w-full max-w-[240px]">
        <path d="M 20 90 A 70 70 0 0 1 160 90" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="14" strokeLinecap="round" />
        <path d="M 20 90 A 70 70 0 0 1 160 90" fill="none" stroke={color} strokeWidth="14" strokeLinecap="round" strokeDasharray={halfCirc} strokeDashoffset={offset} />
      </svg>
      <div className="-mt-12 text-center">
        <div className="text-[10px] uppercase tracking-widest text-zinc-400">{remaining >= 0 ? 'Remaining' : 'Over by'}</div>
        <div className="text-2xl font-extrabold num text-white">{formatMoney(Math.abs(remaining))}</div>
        <div className="text-xs text-zinc-400 mt-0.5">Spent {formatMoney(spent)} of {formatMoney(budget)}</div>
      </div>
    </div>
  )
}

function PaceChart({ pace }) {
  const w = 360, h = 130, pad = 16
  const maxVal = Math.max(pace.monthlyBudget * 1.1, pace.spentTotal * 1.1, 1000)
  const x = (d) => pad + ((d - 1) / Math.max(1, pace.totalDays - 1)) * (w - pad * 2)
  const y = (v) => h - pad - (v / maxVal) * (h - pad * 2)
  const actualPath = pace.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(p.day)} ${y(p.actual)}`).join(' ')
  const budgetY = y(pace.monthlyBudget)
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-36">
      <line x1={pad} y1={budgetY} x2={w - pad} y2={budgetY} stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" strokeWidth="1" />
      <text x={pad} y={Math.max(12, budgetY - 5)} fill="#9ca3af" fontSize="9">Budget {formatMoney(pace.monthlyBudget)}</text>
      {actualPath && <path d={actualPath} fill="none" stroke="var(--lm-accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />}
      {pace.points.length > 0 && (() => {
        const last = pace.points[pace.points.length - 1]
        return <circle cx={x(last.day)} cy={y(last.actual)} r="4" fill="var(--lm-accent-soft)" />
      })()}
      <text x={pad} y={h - 2} fill="#6b7280" fontSize="9">Day 1</text>
      <text x={w - pad} y={h - 2} fill="#6b7280" fontSize="9" textAnchor="end">Day {pace.totalDays}</text>
    </svg>
  )
}

export default function InsightsPage() {
  const { user } = useOSSlice('auth')
  const settings = useSettings()
  const today = getLocalDateStr()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [logs, setLogs] = useState([])
  const [bizLogs, setBizLogs] = useState([])
  const [customCats, setCustomCats] = useState([])
  const [catBudgets, setCatBudgets] = useState([])
  const [editingCat, setEditingCat] = useState(null)
  const [capDraft, setCapDraft] = useState('')

  const loadAll = useCallback(async () => {
    if (!user?.id) return
    const [p, b, ex] = await Promise.all([
      fetchBudgetLogs(user.id),
      fetchBusinessExpenses(user.id),
      fetchMoneyExtras(user.id),
    ])
    setLogs(p || [])
    setBizLogs(b?.rows || [])
    setCustomCats(ex.customCats || [])
    setCatBudgets(ex.catBudgets || [])
  }, [user])

  useEffect(() => {
    if (!user?.id) return
    let active = true
    Promise.all([
      fetchBudgetLogs(user.id),
      fetchBusinessExpenses(user.id),
      fetchMoneyExtras(user.id),
    ]).then(([p, b, ex]) => {
      if (!active) return
      setLogs(p || [])
      setBizLogs(b?.rows || [])
      setCustomCats(ex.customCats || [])
      setCatBudgets(ex.catBudgets || [])
    }).catch(() => {})
    return () => { active = false }
  }, [user])

  const monthlyBudget = Number(settings.monthlyBudget) || 30000
  const pace = useMemo(() => buildMonthlyPace(logs, monthlyBudget, month, today), [logs, monthlyBudget, month, today])
  const cats = useMemo(() => buildCategoryBreakdown(logs, month, customCats, catBudgets), [logs, month, customCats, catBudgets])
  const trend = useMemo(() => buildSixMonthTrend(logs, bizLogs, today), [logs, bizLogs, today])
  const merchants = useMemo(() => buildTopMerchants(logs, month), [logs, month])
  const prevTotal = useMemo(() => buildCategoryBreakdown(logs, prevMonthKey(month)).total, [logs, month])

  const last7Total = useMemo(() => {
    const cut = new Date(`${today}T12:00:00`)
    cut.setDate(cut.getDate() - 6)
    const cutStr = getLocalDateStr(cut)
    return logs.filter((r) => r.date >= cutStr && r.date <= today && !isIncome(r) && !isTransfer(r)).reduce((s, r) => s + (Number(r.amount) || 0), 0)
  }, [logs, today])

  const monthsAvail = useMemo(() => {
    const s = new Set([today.slice(0, 7)])
    for (const r of logs) if (r.date) s.add(String(r.date).slice(0, 7))
    return [...s].sort().reverse()
  }, [logs, today])

  const saveCap = async (catId) => {
    if (!user?.id) return
    await upsertCategoryBudget(user.id, catId, Number(capDraft) || 0, 'personal')
    setEditingCat(null)
    await loadAll()
  }

  const maxTrend = Math.max(...trend.map((t) => Math.max(t.personal, t.biz, t.income)), 1000)
  const monthLabel = new Date(`${month}-15T12:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })

  return (
    <div className="page-container space-y-5">
      <header className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-extrabold text-white tracking-tight">Insights</h1>
        <select className="lm-select w-auto" value={month} onChange={(e) => setMonth(e.target.value)}>
          {monthsAvail.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </header>

      {/* 3 Circular Quick Stat Rings */}
      <section className="grid grid-cols-3 gap-3">
        {[
          { label: 'Last 7 days', val: last7Total },
          { label: 'This month', val: pace.spentTotal },
          { label: 'Last month', val: prevTotal },
        ].map((item) => (
          <div key={item.label} className="lm-card flex flex-col items-center text-center py-4 px-2">
            <div className="w-16 h-16 rounded-full border-2 border-white/[0.14] grid place-items-center mb-2">
              <span className="text-xs font-extrabold text-white num">{item.val >= 1000 ? `${(item.val / 1000).toFixed(item.val >= 10000 ? 0 : 1)}K` : Math.round(item.val)}</span>
            </div>
            <span className="text-[11px] text-zinc-400">{item.label}</span>
          </div>
        ))}
      </section>

      {/* Pace Forecast Headline & Line Chart (AboutMoney) */}
      <section className="lm-card space-y-2">
        <div className="text-lg font-extrabold text-white leading-snug">
          At this pace, {monthLabel.split(' ')[0]} ends near <span style={{ color: 'var(--lm-accent-soft)' }}>{formatMoney(pace.projected)}</span>.
        </div>
        <PaceChart pace={pace} />
        <p className="text-xs font-semibold" style={{ color: pace.projectedDelta >= 0 ? 'var(--lm-accent-soft)' : '#fb7185' }}>
          {pace.projectedDelta >= 0
            ? `${formatMoney(pace.projectedDelta)} under budget if this pace holds.`
            : `${formatMoney(Math.abs(pace.projectedDelta))} over budget if this pace holds.`}
        </p>
      </section>

      {/* In and Out Flow Bar + Semicircle Gauge */}
      <section className="grid md:grid-cols-2 gap-4">
        <div className="lm-card space-y-3">
          <h2 className="text-sm font-bold text-white">Budget Gauge</h2>
          <SemicircleGauge spent={pace.spentTotal} budget={monthlyBudget} />
        </div>
        <div className="lm-card space-y-3">
          <h2 className="text-sm font-bold text-white">In and out</h2>
          <div className="flex justify-between text-xs">
            <div><span className="text-zinc-400 block">Came in</span><span className="text-lg font-extrabold text-emerald-400 num">{formatMoney(pace.incomeTotal)}</span></div>
            <div className="text-right"><span className="text-zinc-400 block">Went out</span><span className="text-lg font-extrabold text-white num">{formatMoney(pace.spentTotal)}</span></div>
          </div>
          <div className="h-5 rounded-full overflow-hidden bg-white/[0.06] flex">
            {cats.rows.slice(0, 6).map((c) => (
              <div key={c.id} style={{ width: `${c.sharePct}%`, background: c.color }} title={`${c.label}: ${formatMoney(c.amount)}`} />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {cats.rows.slice(0, 5).map((c) => (
              <span key={c.id} className="text-[11px] text-zinc-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full" style={{ background: c.color }} />{c.label} {c.sharePct}%
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Gist Money Donut Chart + Category Budgets & Deltas */}
      <section className="lm-card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Where it goes</h2>
          <span className="text-[11px] text-zinc-400">Tap a cap to edit monthly budget</span>
        </div>
        <DonutChart slices={cats.rows.slice(0, 7)} total={cats.total} />
        <div className="divide-y divide-white/[0.06]">
          {cats.rows.map((c) => (
            <div key={c.id} className="py-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Link href={`/history?category=${c.id}&month=${month}`} className="flex items-center gap-2 text-sm font-semibold text-white no-underline hover:underline">
                  <span className="w-3 h-3 rounded-full" style={{ background: c.color }} />
                  {c.label}
                </Link>
                <div className="flex items-center gap-3">
                  {c.deltaPct !== null && (
                    <span className={`text-[11px] font-semibold flex items-center gap-0.5 ${c.deltaPct > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {c.deltaPct > 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                      {Math.abs(c.deltaPct)}%
                    </span>
                  )}
                  <span className="text-sm font-bold num text-white">{formatMoney(c.amount)}</span>
                </div>
              </div>
              {editingCat === c.id ? (
                <div className="flex items-center gap-2">
                  <input className="lm-input num py-1 text-xs" type="number" value={capDraft} onChange={(e) => setCapDraft(e.target.value)} placeholder="Monthly cap ₹" autoFocus />
                  <button type="button" onClick={() => saveCap(c.id)} className="lm-btn-primary py-1 px-3 text-xs">Save</button>
                  <button type="button" onClick={() => setEditingCat(null)} className="lm-btn-ghost py-1 px-2 text-xs">Cancel</button>
                </div>
              ) : (
                <div className="flex items-center justify-between text-[11px]">
                  {c.budget > 0 ? (
                    <span style={{ color: c.remaining >= 0 ? 'var(--lm-accent-soft)' : '#fb7185' }}>
                      {c.remaining >= 0 ? `${formatMoney(c.remaining)} under ${formatMoney(c.budget)} budget` : `${formatMoney(Math.abs(c.remaining))} over ${formatMoney(c.budget)} budget`}
                    </span>
                  ) : (
                    <span className="text-zinc-500">{c.sharePct}% of total</span>
                  )}
                  <button type="button" onClick={() => { setEditingCat(c.id); setCapDraft(c.budget ? String(c.budget) : '') }} className="text-zinc-400 hover:text-white bg-transparent border-0 cursor-pointer text-[11px]">
                    {c.budget > 0 ? 'Edit cap' : '+ Set cap'}
                  </button>
                </div>
              )}
              {c.budget > 0 && (
                <div className="lm-track" style={{ height: 5 }}>
                  <div className={`lm-fill ${c.amount > c.budget ? 'lm-fill-danger' : ''}`} style={{ width: `${Math.min(100, (c.amount / c.budget) * 100)}%`, background: c.amount > c.budget ? '#f43f5e' : c.color }} />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 6-Month Spending Trend + Top Merchants */}
      <section className="grid md:grid-cols-2 gap-4">
        <div className="lm-card space-y-3">
          <h2 className="text-sm font-bold text-white">6-month trend</h2>
          <div className="grid grid-cols-6 gap-2 items-end h-36 pt-4">
            {trend.map((t) => (
              <div key={t.ym} className="flex flex-col items-center gap-1 h-full justify-end">
                <div className="w-full flex items-end justify-center gap-1 h-full">
                  <div className="w-3 rounded-t-md" style={{ height: `${Math.max(4, (t.personal / maxTrend) * 100)}%`, background: 'var(--lm-accent)' }} title={`Personal: ${formatMoney(t.personal)}`} />
                  {t.biz > 0 && <div className="w-2.5 rounded-t-md bg-sky-400/80" style={{ height: `${Math.max(4, (t.biz / maxTrend) * 100)}%` }} title={`Business: ${formatMoney(t.biz)}`} />}
                </div>
                <span className="text-[10px] text-zinc-400">{t.label}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-4 text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: 'var(--lm-accent)' }} />Personal</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-sky-400/80" />Business</span>
          </div>
        </div>

        <div className="lm-card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">Top merchants</h2>
            <Link href={`/history?month=${month}`} className="text-xs text-zinc-400 hover:text-white flex items-center gap-1">See all <ArrowRight size={12} /></Link>
          </div>
          <div className="space-y-2">
            {merchants.length === 0 && <p className="text-xs text-zinc-500">No spending logged in {monthLabel}.</p>}
            {merchants.map((m) => (
              <div key={m.name} className="flex items-center justify-between text-xs py-1">
                <div className="min-w-0">
                  <div className="text-white font-semibold truncate">{m.name}</div>
                  <div className="text-[10px] text-zinc-500">{m.count} {m.count === 1 ? 'payment' : 'payments'}</div>
                </div>
                <span className="font-bold num text-white">{formatMoney(m.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
