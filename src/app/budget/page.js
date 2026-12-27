'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Search, Palette, ChevronRight, ArrowUpRight, Sparkles, CalendarClock } from 'lucide-react'
import { useOSSlice } from '@/lib/context/OSContext'
import { useSettings } from '@/lib/hooks/useSettings'
import { getLocalDateStr } from '@/lib/utils/dates'
import { formatMoney } from '@/lib/utils/money'
import { fetchBudgetLogs, getCategoryById, isExcludedFromDaily } from '@/lib/utils/budget'
import { fetchBusinessExpenses } from '@/lib/utils/businessExpenses'
import { fetchMoneyExtras, formatPaymentMode } from '@/lib/utils/accounts'
import { buildWeekRings, buildMonthlyPace, buildCategoryBreakdown, generateInsights, isIncome, isTransfer, cleanDesc } from '@/lib/utils/moneyAnalytics'
import { createClient } from '@/lib/supabase/client'
import BudgetModeSwitch from '@/components/budget/BudgetModeSwitch'
import CustomizeDrawer from '@/components/budget/CustomizeDrawer'
import EditExpenseSheet from '@/components/budget/EditExpenseSheet'
import CategoryIcon from '@/components/budget/CategoryIcon'

function DayRing({ ring, selected, onClick }) {
  const r = 17
  const circ = 2 * Math.PI * r
  const offset = circ * (1 - Math.max(0, Math.min(1, ring.pct)))
  const stroke = ring.over ? '#f43f5e' : ring.pct > 0 ? 'var(--lm-accent)' : 'rgba(255,255,255,0.12)'
  return (
    <button
      type="button"
      onClick={onClick}
      className={`lm-ring-btn ${selected ? 'is-selected' : ''} ${ring.isToday ? 'is-today' : ''}`}
      aria-label={`${ring.date}: ${formatMoney(ring.spent)}`}
    >
      <span className="lm-ring-letter text-[11px] font-semibold opacity-75">{ring.letter}</span>
      <span className="relative w-10 h-10 grid place-items-center">
        <svg width="40" height="40" viewBox="0 0 42 42" className="-rotate-90">
          <circle cx="21" cy="21" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3" />
          <circle cx="21" cy="21" r={r} fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset} />
        </svg>
        <span className="absolute text-[11px] font-bold num">{ring.dayNum}</span>
      </span>
    </button>
  )
}

export default function BudgetPage() {
  const { user } = useOSSlice('auth')
  const settings = useSettings()
  const today = getLocalDateStr()
  const thisMonth = today.slice(0, 7)

  const [logs, setLogs] = useState([])
  const [bizLogs, setBizLogs] = useState([])
  const [subs, setSubs] = useState([])
  const [accounts, setAccounts] = useState([])
  const [customCats, setCustomCats] = useState([])
  const [catBudgets, setCatBudgets] = useState([])
  const [loading, setLoading] = useState(true)

  const [selectedDate, setSelectedDate] = useState(today)
  const [feedFilter, setFeedFilter] = useState('all') // all | spent | received | bills
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [editingRow, setEditingRow] = useState(null)

  const loadAll = useCallback(async () => {
    if (!user?.id) return
    try {
      const [bLogs, bizRes, ex, subRes] = await Promise.all([
        fetchBudgetLogs(user.id),
        fetchBusinessExpenses(user.id),
        fetchMoneyExtras(user.id),
        createClient().from('subscriptions').select('*').eq('user_id', user.id).order('next_charge_date', { ascending: true }),
      ])
      setLogs(bLogs || [])
      setBizLogs(bizRes?.rows || [])
      setAccounts(ex.accounts || [])
      setCustomCats(ex.customCats || [])
      setCatBudgets(ex.catBudgets || [])
      setSubs(subRes?.data || [])
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!user?.id) return
    let active = true
    Promise.all([
      fetchBudgetLogs(user.id),
      fetchBusinessExpenses(user.id),
      fetchMoneyExtras(user.id),
      createClient().from('subscriptions').select('*').eq('user_id', user.id).order('next_charge_date', { ascending: true }),
    ]).then(([bLogs, bizRes, ex, subRes]) => {
      if (!active) return
      setLogs(bLogs || [])
      setBizLogs(bizRes?.rows || [])
      setAccounts(ex.accounts || [])
      setCustomCats(ex.customCats || [])
      setCatBudgets(ex.catBudgets || [])
      setSubs(subRes?.data || [])
      setLoading(false)
    }).catch(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user])
  useEffect(() => {
    const h = () => loadAll()
    window.addEventListener('lokios:money-changed', h)
    return () => window.removeEventListener('lokios:money-changed', h)
  }, [loadAll])

  const widgets = settings.dashboardWidgets || {}
  const dailyLimit = Number(settings.dailyBudget) || 1000
  const monthlyBudget = Number(settings.monthlyBudget) || 30000

  const weekRings = useMemo(() => buildWeekRings(logs, dailyLimit, today), [logs, dailyLimit, today])
  const pace = useMemo(() => buildMonthlyPace(logs, monthlyBudget, thisMonth, today), [logs, monthlyBudget, thisMonth, today])
  const catData = useMemo(() => buildCategoryBreakdown(logs, thisMonth, customCats, catBudgets), [logs, thisMonth, customCats, catBudgets])
  const insights = useMemo(() => generateInsights({ logs, bizLogs, subs, accounts, settings, today }), [logs, bizLogs, subs, accounts, settings, today])

  const selectedDayRows = useMemo(() => {
    return logs.filter((r) => {
      if (r.date !== selectedDate) return false
      if (feedFilter === 'spent') return !isIncome(r) && !isTransfer(r)
      if (feedFilter === 'received') return isIncome(r)
      if (feedFilter === 'bills') return r.category === 'subscriptions' || r.category === 'utilities' || isExcludedFromDaily(r)
      return true
    })
  }, [logs, selectedDate, feedFilter])

  const selectedDaySpend = useMemo(() => {
    return logs
      .filter((r) => r.date === selectedDate && !isIncome(r) && !isTransfer(r) && !isExcludedFromDaily(r))
      .reduce((s, r) => s + (Number(r.amount) || 0), 0)
  }, [logs, selectedDate])

  const recentFallback = useMemo(() => {
    return logs.filter((r) => {
      if (feedFilter === 'spent') return !isIncome(r) && !isTransfer(r)
      if (feedFilter === 'received') return isIncome(r)
      if (feedFilter === 'bills') return r.category === 'subscriptions' || r.category === 'utilities' || isExcludedFromDaily(r)
      return true
    }).slice(0, 6)
  }, [logs, feedFilter])

  const upcomingBills = useMemo(() => {
    return subs.filter((s) => s.active && s.next_charge_date).slice(0, 4)
  }, [subs])

  const bizMonthTotal = useMemo(() => {
    return bizLogs.filter((r) => String(r.date || '').startsWith(thisMonth)).reduce((s, r) => s + (Number(r.amount) || 0), 0)
  }, [bizLogs, thisMonth])

  const prettyDate = new Date(`${selectedDate}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
  const monthName = new Date(`${thisMonth}-15T12:00:00`).toLocaleDateString('en-IN', { month: 'long' })
  const lastDayNum = new Date(Number(thisMonth.slice(0, 4)), Number(thisMonth.slice(5, 7)), 0).getDate()

  return (
    <div className="page-container space-y-5">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-zinc-400">{prettyDate}</p>
          <div className="mt-1"><BudgetModeSwitch /></div>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/history" className="w-10 h-10 rounded-full bg-white/[0.06] border border-white/[0.08] grid place-items-center text-zinc-200 hover:bg-white/[0.1]" aria-label="Search history">
            <Search size={17} />
          </Link>
          <button type="button" onClick={() => setCustomizeOpen(true)} className="w-10 h-10 rounded-full bg-white/[0.06] border border-white/[0.08] grid place-items-center text-zinc-200 hover:bg-white/[0.1] cursor-pointer" aria-label="Customize dashboard">
            <Palette size={17} />
          </button>
          <Link href="/settings" className="w-10 h-10 rounded-full grid place-items-center text-xs font-extrabold text-black shrink-0" style={{ background: 'var(--lm-accent)' }} aria-label="Settings">
            {(user?.email || 'L')[0].toUpperCase()}
          </Link>
        </div>
      </header>

      {/* 7-day circular spend rings */}
      {widgets.weekRings !== false && (
        <section className="lm-ring-strip" aria-label="Last 7 days spending">
          {weekRings.map((ring) => (
            <DayRing key={ring.date} ring={ring} selected={selectedDate === ring.date} onClick={() => setSelectedDate(ring.date)} />
          ))}
        </section>
      )}

      {/* Hero Spending Card (AboutMoney OLED Style) */}
      <section className="lm-card lm-card-accent space-y-4">
        <div>
          <p className="lm-hero-label">{selectedDate === today ? 'You spent today' : `Spent on ${selectedDate}`}</p>
          <div className="flex items-baseline gap-3 mt-1 flex-wrap">
            <h1 className="lm-hero-amount">{formatMoney(selectedDaySpend)}.</h1>
            <span className="text-xs font-semibold" style={{ color: selectedDaySpend > dailyLimit ? '#fb7185' : 'var(--lm-accent-soft)' }}>
              {selectedDaySpend > dailyLimit
                ? `${formatMoney(selectedDaySpend - dailyLimit)} over daily limit`
                : `${formatMoney(dailyLimit - selectedDaySpend)} left of ${formatMoney(dailyLimit)}`}
            </span>
          </div>
        </div>

        {widgets.paceBar !== false && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-300 font-semibold">{monthName}</span>
              <span className="num text-zinc-200 font-semibold">{formatMoney(pace.spentTotal)} <span className="text-zinc-500">of {formatMoney(monthlyBudget)}</span></span>
            </div>
            <div className="lm-track">
              <div
                className={`lm-fill ${pace.pctUsed >= 100 ? 'lm-fill-danger' : pace.pctUsed >= 82 ? 'lm-fill-warn' : ''}`}
                style={{ width: `${Math.max(2, pace.pctUsed)}%` }}
              />
            </div>
            <div className="flex flex-col gap-0.5 text-xs">
              <span style={{ color: pace.overBudget ? '#fb7185' : 'var(--lm-accent-soft)' }}>
                {pace.overBudget
                  ? `${formatMoney(Math.abs(pace.remainingBudget))} over your ${monthName} budget.`
                  : `${formatMoney(pace.safePerDay)} a day keeps you under ${formatMoney(monthlyBudget)} till ${lastDayNum} ${monthName.slice(0, 3)}.`}
              </span>
              {pace.incomeTotal > 0 && (
                <span className="text-emerald-400/90 font-medium">{formatMoney(pace.incomeTotal)} came in this month.</span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Natural-language inline trigger */}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent('lokios:quickadd'))}
        className="w-full lm-card lm-card-interactive flex items-center justify-between gap-3 py-3 px-4 cursor-pointer text-left"
      >
        <div className="flex items-center gap-2.5 text-sm text-zinc-400 min-w-0">
          <Sparkles size={16} style={{ color: 'var(--lm-accent-soft)' }} className="shrink-0" />
          <span className="truncate">Type like a text: &ldquo;Coffee 250 gpay&rdquo; or scan receipt…</span>
        </div>
        <span className="lm-badge lm-badge-accent shrink-0">⌘K</span>
      </button>

      {/* Smart Weekly Insights */}
      {widgets.insights !== false && insights.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">This week</h2>
            <Link href="/insights" className="text-xs font-semibold flex items-center gap-0.5" style={{ color: 'var(--lm-accent-soft)' }}>
              Insights <ChevronRight size={13} />
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {insights.map((ins) => (
              <Link key={ins.id} href={ins.href} className="lm-insight-card">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{ins.title}</div>
                  <div className="text-[11px] text-zinc-400 mt-0.5 truncate">{ins.sub}</div>
                </div>
                <span className={`lm-badge shrink-0 ${ins.tone === 'warn' ? 'lm-badge-warn' : ins.tone === 'good' ? 'lm-badge-accent' : ''}`}>
                  {ins.action}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Accounts Strip */}
      {widgets.accountsStrip !== false && accounts.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Accounts & UPI</h2>
            <Link href="/accounts" className="text-xs text-zinc-400 hover:text-white flex items-center gap-0.5">Manage <ChevronRight size={13} /></Link>
          </div>
          <div className="lm-scroll-x">
            {accounts.map((a) => (
              <Link key={a.id} href="/accounts" className="lm-card shrink-0 py-3 px-4 min-w-[150px] hover:border-white/20 no-underline">
                <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ background: a.color || 'var(--lm-accent)' }} />
                  <span className="truncate">{a.name}</span>
                </div>
                <div className="text-sm font-bold text-white num mt-1">{formatMoney(a.balance)}</div>
                <div className="text-[10px] text-zinc-500 uppercase mt-0.5">{a.type.replace('_', ' ')}{a.last4 ? ` · •${a.last4}` : ''}</div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Filtered Activity Timeline */}
      <section className="lm-card space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="lm-seg">
            {[['all', 'All'], ['spent', 'Spent'], ['received', 'Received'], ['bills', 'Bills']].map(([id, label]) => (
              <button key={id} type="button" onClick={() => setFeedFilter(id)} className={`lm-seg-btn ${feedFilter === id ? 'is-active' : ''}`} style={{ padding: '5px 12px', fontSize: '0.74rem' }}>
                {label}
              </button>
            ))}
          </div>
          <Link href="/history" className="text-xs font-semibold flex items-center gap-1" style={{ color: 'var(--lm-accent-soft)' }}>
            Full history & filters <ArrowUpRight size={13} />
          </Link>
        </div>

        {loading ? (
          <div className="py-6 text-center text-xs text-zinc-500">Loading your transactions…</div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {(selectedDayRows.length > 0 ? selectedDayRows : recentFallback).map((row) => {
              const cat = getCategoryById(row.category, customCats)
              const inc = isIncome(row)
              return (
                <button key={row.id} type="button" onClick={() => setEditingRow(row)} className="lm-tx-row">
                  <div className="lm-tx-icon" style={{ background: cat.bgColor || 'rgba(255,255,255,0.08)' }}>
                    <CategoryIcon name={cat.icon} size={16} color={cat.color} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{cleanDesc(row) || cat.shortLabel}</div>
                    <div className="text-[11px] text-zinc-400 flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span>{cat.shortLabel}</span>
                      <span>·</span>
                      <span>{row.date}</span>
                      {row.payment_mode && <span className="lm-badge">{formatPaymentMode(row.payment_mode)}</span>}
                    </div>
                  </div>
                  <div className={`text-sm font-bold num shrink-0 ${inc ? 'text-emerald-400' : 'text-white'}`}>
                    {inc ? '+' : ''}{formatMoney(row.amount)}
                  </div>
                </button>
              )
            })}
            {selectedDayRows.length === 0 && logs.length > 0 && (
              <div className="pt-2 text-[11px] text-zinc-500 text-center">No entries on {selectedDate} — showing latest transactions.</div>
            )}
            {logs.length === 0 && (
              <div className="py-8 text-center text-xs text-zinc-500">No transactions yet. Tap + to add your first expense!</div>
            )}
          </div>
        )}
      </section>

      {/* Top Category Bars */}
      {widgets.categoryMini !== false && catData.rows.length > 0 && (
        <section className="lm-card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">Top categories · {monthName}</h2>
            <Link href="/insights" className="text-xs text-zinc-400 hover:text-white flex items-center gap-0.5">All <ChevronRight size={13} /></Link>
          </div>
          <div className="space-y-2.5">
            {catData.rows.slice(0, 5).map((c) => (
              <Link key={c.id} href={`/history?category=${c.id}&month=${thisMonth}`} className="block space-y-1 no-underline">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-200 font-medium flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />
                    {c.label}
                  </span>
                  <span className="num text-zinc-300 font-semibold">{formatMoney(c.amount)} <span className="text-zinc-500">({c.sharePct}%)</span></span>
                </div>
                <div className="lm-track" style={{ height: 6 }}>
                  <div className="lm-fill" style={{ width: `${Math.max(3, c.sharePct)}%`, background: c.color }} />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Upcoming Bills */}
      {widgets.upcomingBills !== false && upcomingBills.length > 0 && (
        <section className="lm-card space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2"><CalendarClock size={15} style={{ color: 'var(--lm-accent-soft)' }} /> Upcoming bills & EMIs</h2>
            <Link href="/accounts?tab=bills" className="text-xs text-zinc-400 hover:text-white flex items-center gap-0.5">Manage <ChevronRight size={13} /></Link>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {upcomingBills.map((s) => (
              <div key={s.id} className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{s.name}</div>
                  <div className="text-[11px] text-zinc-400">{s.next_charge_date} · {s.scope}</div>
                </div>
                <span className="text-xs font-bold num text-white shrink-0">{formatMoney(s.amount)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Optional Business Snapshot */}
      {widgets.businessMini && (
        <Link href="/business" className="lm-card flex items-center justify-between no-underline">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Business · {monthName}</div>
            <div className="text-2xl font-extrabold num text-white mt-0.5">{formatMoney(bizMonthTotal)}</div>
          </div>
          <span className="lm-badge lm-badge-accent">Open ledger</span>
        </Link>
      )}

      <CustomizeDrawer open={customizeOpen} onClose={() => setCustomizeOpen(false)} settings={settings} userId={user?.id} />
      <EditExpenseSheet row={editingRow} open={!!editingRow} onClose={() => setEditingRow(null)} userId={user?.id} customCats={customCats} accounts={accounts} onChanged={loadAll} />
    </div>
  )
}
