'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Search, Palette, SlidersHorizontal, ChevronRight, ArrowUpRight, Sparkles, X } from 'lucide-react'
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
import FilterSheet from '@/components/budget/FilterSheet'
import CategoryIcon from '@/components/budget/CategoryIcon'

function DayRing({ ring, selected, onClick }) {
  const r = 15
  const circ = 2 * Math.PI * r
  const offset = circ * (1 - Math.max(0, Math.min(1, ring.pct)))
  const stroke = ring.over ? '#fb7185' : ring.pct > 0 ? 'var(--lm-accent)' : 'rgba(255,255,255,0.12)'
  return (
    <button
      type="button"
      onClick={onClick}
      className={`lm-ring-btn ${selected ? 'is-selected' : ''} ${ring.isToday ? 'is-today' : ''}`}
      aria-label={`${ring.date}: ${formatMoney(ring.spent)}`}
    >
      <span className="lm-ring-letter text-[10px] font-semibold opacity-80">{ring.letter}</span>
      <span className="relative w-9 h-9 grid place-items-center">
        <svg width="36" height="36" viewBox="0 0 38 38" className="-rotate-90">
          <circle cx="19" cy="19" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="2.8" />
          <circle cx="19" cy="19" r={r} fill="none" stroke={stroke} strokeWidth="2.8" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset} />
        </svg>
        <span className="absolute text-[11px] font-bold num">{ring.dayNum}</span>
      </span>
    </button>
  )
}

const DEFAULT_FILTERS = {
  txType: 'all', ledger: 'personal', month: 'all', dateFrom: '', dateTo: '',
  minAmt: '', maxAmt: '', mode: 'all', categories: [], scopeFlag: 'all', sortBy: 'date_desc',
}

function shortDateLabel(dateStr) {
  if (!dateStr) return ''
  return new Date(`${dateStr}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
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
  const [quickTab, setQuickTab] = useState('today') // today | all | spent | received
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [filterOpen, setFilterOpen] = useState(false)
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

  const extraFilterCount = useMemo(() => {
    let n = 0
    if (filters.month !== 'all') n++
    if (filters.dateFrom || filters.dateTo) n++
    if (filters.minAmt || filters.maxAmt) n++
    if (filters.mode !== 'all') n++
    if (filters.categories.length) n += filters.categories.length
    if (filters.scopeFlag !== 'all') n++
    return n
  }, [filters])

  const activeFilterChips = useMemo(() => {
    const chips = []
    if (filters.month !== 'all') chips.push({ k: 'month', label: filters.month, clear: () => setFilters((f) => ({ ...f, month: 'all' })) })
    if (filters.dateFrom || filters.dateTo) chips.push({ k: 'dates', label: `${filters.dateFrom || '…'} → ${filters.dateTo || '…'}`, clear: () => setFilters((f) => ({ ...f, dateFrom: '', dateTo: '' })) })
    if (filters.mode !== 'all') chips.push({ k: 'mode', label: formatPaymentMode(filters.mode), clear: () => setFilters((f) => ({ ...f, mode: 'all' })) })
    if (filters.scopeFlag !== 'all') chips.push({ k: 'scope', label: filters.scopeFlag === 'daily' ? 'Daily only' : 'Excluded', clear: () => setFilters((f) => ({ ...f, scopeFlag: 'all' })) })
    if (filters.minAmt || filters.maxAmt) chips.push({ k: 'amt', label: `₹${filters.minAmt || 0}–${filters.maxAmt || '∞'}`, clear: () => setFilters((f) => ({ ...f, minAmt: '', maxAmt: '' })) })
    for (const cid of filters.categories) {
      const cat = getCategoryById(cid, customCats)
      chips.push({ k: `cat-${cid}`, label: cat?.shortLabel || cid, clear: () => setFilters((f) => ({ ...f, categories: f.categories.filter((x) => x !== cid) })) })
    }
    return chips
  }, [filters, customCats])

  const filteredRows = useMemo(() => {
    const min = filters.minAmt !== '' ? parseFloat(filters.minAmt) : null
    const max = filters.maxAmt !== '' ? parseFloat(filters.maxAmt) : null
    const hasDateOverride = filters.month !== 'all' || !!filters.dateFrom || !!filters.dateTo

    const list = logs.filter((r) => {
      if (quickTab === 'today' && !hasDateOverride && r.date !== selectedDate) return false
      const effectiveType = filters.txType !== 'all'
        ? filters.txType
        : quickTab === 'spent' ? 'expense' : quickTab === 'received' ? 'income' : 'all'
      if (effectiveType === 'income' && !isIncome(r)) return false
      if (effectiveType === 'expense' && (isIncome(r) || isTransfer(r))) return false

      if (filters.month !== 'all' && !String(r.date || '').startsWith(filters.month)) return false
      if (filters.dateFrom && r.date < filters.dateFrom) return false
      if (filters.dateTo && r.date > filters.dateTo) return false
      if (filters.mode !== 'all' && String(r.payment_mode || '').toLowerCase() !== filters.mode) return false
      if (filters.categories.length && !filters.categories.includes(r.category === 'utilities' ? 'subscriptions' : (r.category || 'other'))) return false
      if (filters.scopeFlag === 'daily' && isExcludedFromDaily(r)) return false
      if (filters.scopeFlag === 'excluded' && !isExcludedFromDaily(r)) return false
      const amt = Number(r.amount) || 0
      if (min != null && !Number.isNaN(min) && amt < min) return false
      if (max != null && !Number.isNaN(max) && amt > max) return false
      return true
    })

    if (filters.sortBy === 'amt_desc') list.sort((a, b) => Number(b.amount) - Number(a.amount))
    else if (filters.sortBy === 'amt_asc') list.sort((a, b) => Number(a.amount) - Number(b.amount))
    else if (filters.sortBy === 'date_asc') list.sort((a, b) => String(a.date).localeCompare(String(b.date)))
    else list.sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.created_at || '').localeCompare(String(a.created_at || '')))
    return list
  }, [logs, quickTab, selectedDate, filters])

  const visibleRows = filteredRows.slice(0, 12)

  const selectedDaySpend = useMemo(() => {
    return logs
      .filter((r) => r.date === selectedDate && !isIncome(r) && !isTransfer(r) && !isExcludedFromDaily(r))
      .reduce((s, r) => s + (Number(r.amount) || 0), 0)
  }, [logs, selectedDate])

  const monthsAvailable = useMemo(() => {
    const s = new Set()
    for (const r of logs) if (r.date) s.add(String(r.date).slice(0, 7))
    return [...s].sort().reverse()
  }, [logs])

  const handleTabSelect = (id) => {
    setQuickTab(id)
    setFilters((f) => ({
      ...f,
      txType: id === 'spent' ? 'expense' : id === 'received' ? 'income' : 'all',
    }))
  }

  const handleFilterChange = (patch) => {
    setFilters((f) => ({ ...f, ...patch }))
    if (Object.prototype.hasOwnProperty.call(patch, 'txType')) {
      setQuickTab(patch.txType === 'expense' ? 'spent' : patch.txType === 'income' ? 'received' : 'all')
    } else if (patch.month && patch.month !== 'all') {
      if (quickTab === 'today') setQuickTab('all')
    } else if (patch.dateFrom || patch.dateTo) {
      if (quickTab === 'today') setQuickTab('all')
    }
  }

  const prettyDate = shortDateLabel(selectedDate)
  const monthName = new Date(`${thisMonth}-15T12:00:00`).toLocaleDateString('en-IN', { month: 'long' })
  const lastDayNum = new Date(Number(thisMonth.slice(0, 4)), Number(thisMonth.slice(5, 7)), 0).getDate()

  return (
    <div className="page-container space-y-3.5">
      {/* Compact Header */}
      <header className="flex items-center justify-between gap-2">
        <BudgetModeSwitch />
        <div className="flex items-center gap-2">
          <Link href="/history" className="lm-circle-btn" aria-label="Search history">
            <Search size={16} />
          </Link>
          <button type="button" onClick={() => setCustomizeOpen(true)} className="lm-circle-btn" aria-label="Customize theme">
            <Palette size={16} />
          </button>
          <Link href="/settings" className="lm-circle-btn text-xs font-extrabold border-0" style={{ background: 'var(--lm-accent)', color: '#03150d' }} aria-label="Settings">
            {(user?.email || 'L')[0].toUpperCase()}
          </Link>
        </div>
      </header>

      {/* Compact 7-day spend rings */}
      {widgets.weekRings !== false && (
        <section className="lm-ring-strip" aria-label="Last 7 days spending">
          {weekRings.map((ring) => (
            <DayRing
              key={ring.date}
              ring={ring}
              selected={quickTab === 'today' && selectedDate === ring.date}
              onClick={() => {
                setSelectedDate(ring.date)
                setQuickTab('today')
                setFilters((f) => ({ ...f, month: 'all', dateFrom: '', dateTo: '', txType: 'all' }))
              }}
            />
          ))}
        </section>
      )}

      {/* Compact Hero Spending Card */}
      <section className="lm-card lm-card-accent space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="lm-hero-label">{selectedDate === today ? 'Spent today' : prettyDate}</span>
          <span className="text-xs font-semibold num" style={{ color: selectedDaySpend > dailyLimit ? '#fb7185' : 'var(--lm-accent-soft)' }}>
            {selectedDaySpend > dailyLimit
              ? `${formatMoney(selectedDaySpend - dailyLimit)} over`
              : `${formatMoney(dailyLimit - selectedDaySpend)} left`}
          </span>
        </div>
        <div className="lm-hero-amount">{formatMoney(selectedDaySpend)}</div>

        {widgets.paceBar !== false && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-semibold">{monthName}</span>
              <span className="num text-white font-semibold">{formatMoney(pace.spentTotal)} <span className="text-slate-400 font-normal">/ {formatMoney(monthlyBudget)}</span></span>
            </div>
            <div className="lm-track">
              <div className={`lm-fill ${pace.pctUsed >= 100 ? 'lm-fill-danger' : pace.pctUsed >= 82 ? 'lm-fill-warn' : ''}`} style={{ width: `${Math.max(2, pace.pctUsed)}%` }} />
            </div>
            <div className="flex items-center justify-between text-[11px] gap-2 flex-wrap">
              <span style={{ color: pace.overBudget ? '#fb7185' : 'var(--lm-accent-soft)' }}>
                {pace.overBudget ? `${formatMoney(Math.abs(pace.remainingBudget))} over budget` : `${formatMoney(pace.safePerDay)}/day till ${lastDayNum} ${monthName.slice(0, 3)}`}
              </span>
              {pace.incomeTotal > 0 && <span className="text-emerald-400 font-semibold">+{formatMoney(pace.incomeTotal)} in</span>}
            </div>
          </div>
        )}
      </section>

      {/* Compact Smart Add trigger */}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent('lokios:quickadd'))}
        className="w-full lm-card flex items-center gap-2.5 py-3 px-3.5 cursor-pointer text-left"
      >
        <Sparkles size={16} style={{ color: 'var(--lm-accent-soft)' }} className="shrink-0" />
        <span className="text-sm text-slate-300 truncate flex-1">Speak or type: &ldquo;coffee 450 via GPay&rdquo;…</span>
        <span className="hidden lg:inline lm-badge lm-badge-accent">⌘K</span>
      </button>

      {/* Horizontal Insights Strip */}
      {widgets.insights !== false && insights.length > 0 && (
        <div className="lm-scroll-x">
          {insights.map((ins) => (
            <Link key={ins.id} href={ins.href} className="lm-insight-card shrink-0 max-w-[270px]">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{ins.title}</div>
                <div className="text-[11px] text-slate-400 truncate">{ins.sub}</div>
              </div>
              <span className={`lm-badge shrink-0 ${ins.tone === 'warn' ? 'lm-badge-warn' : 'lm-badge-accent'}`}>{ins.action}</span>
            </Link>
          ))}
        </div>
      )}

      {/* Activity Feed — Today / All / Spent / Received + Compact Filter Circle */}
      <section className="lm-card space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="lm-seg min-w-0 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
            {[['today', 'Today'], ['all', 'All'], ['spent', 'Spent'], ['received', 'In']].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => handleTabSelect(id)}
                className={`lm-seg-btn ${quickTab === id ? 'is-active' : ''}`}
                style={{ padding: '5px 10px', fontSize: '0.73rem' }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setFilterOpen(true)}
              className={`lm-circle-btn ${extraFilterCount > 0 ? 'is-active' : ''}`}
              style={{ width: 34, height: 34 }}
              aria-label="Open filters"
            >
              <SlidersHorizontal size={14} />
              {extraFilterCount > 0 && <span className="lm-circle-dot">{extraFilterCount}</span>}
            </button>
            <Link href="/history" className="lm-circle-btn" style={{ width: 34, height: 34 }} aria-label="Full history">
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </div>

        {/* Removable active filter chips (only when extra filters are active) */}
        {activeFilterChips.length > 0 && (
          <div className="lm-scroll-x">
            {activeFilterChips.map((chip) => (
              <button key={chip.k} type="button" onClick={chip.clear} className="lm-chip is-active" style={{ padding: '4px 9px', fontSize: '0.7rem' }}>
                {chip.label} <X size={11} />
              </button>
            ))}
            <button type="button" onClick={() => setFilters(DEFAULT_FILTERS)} className="lm-chip" style={{ padding: '4px 9px', fontSize: '0.7rem' }}>
              Clear
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-5 text-center text-xs text-slate-400">Loading…</div>
        ) : visibleRows.length === 0 ? (
          <div className="py-5 text-center space-y-2">
            <p className="text-xs text-slate-400">
              {quickTab === 'today' && extraFilterCount === 0 ? `No entries on ${prettyDate}.` : 'No matching entries.'}
            </p>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {quickTab === 'today' && (
                <button type="button" onClick={() => handleTabSelect('all')} className="lm-chip">Show all entries</button>
              )}
              {extraFilterCount > 0 && (
                <button type="button" onClick={() => setFilters(DEFAULT_FILTERS)} className="lm-chip">Reset filters</button>
              )}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {visibleRows.map((row) => {
              const cat = getCategoryById(row.category, customCats)
              const inc = isIncome(row)
              return (
                <button key={row.id} type="button" onClick={() => setEditingRow(row)} className="lm-tx-row">
                  <div className="lm-tx-icon" style={{ background: cat.bgColor || 'rgba(255,255,255,0.08)' }}>
                    <CategoryIcon name={cat.icon} size={15} color={cat.color} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{cleanDesc(row) || cat.shortLabel}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5 truncate">
                      <span>{cat.shortLabel}</span>
                      <span>·</span>
                      <span>{shortDateLabel(row.date)}</span>
                      {row.payment_mode && <span className="lm-badge">{formatPaymentMode(row.payment_mode)}</span>}
                    </div>
                  </div>
                  <div className={`text-sm font-bold num shrink-0 ${inc ? 'text-emerald-400' : 'text-white'}`}>
                    {inc ? '+' : ''}{formatMoney(row.amount)}
                  </div>
                </button>
              )
            })}
          </div>
        )}

        {filteredRows.length > visibleRows.length && (
          <Link href="/history" className="block text-center text-xs font-semibold pt-1 no-underline" style={{ color: 'var(--lm-accent-soft)' }}>
            See all {filteredRows.length} entries in History →
          </Link>
        )}
      </section>

      {/* Compact Top Categories */}
      {widgets.categoryMini !== false && catData.rows.length > 0 && (
        <section className="lm-card space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">{monthName} top categories</h2>
            <Link href="/insights" className="text-xs font-semibold flex items-center gap-0.5 no-underline" style={{ color: 'var(--lm-accent-soft)' }}>
              Insights <ChevronRight size={13} />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {catData.rows.slice(0, 4).map((c) => (
              <Link key={c.id} href={`/history?category=${c.id}&month=${thisMonth}`} className="p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.06] space-y-1.5 no-underline">
                <div className="flex items-center justify-between text-xs gap-1">
                  <span className="text-slate-200 font-medium truncate">{c.label}</span>
                  <span className="num text-white font-bold shrink-0">{formatMoney(c.amount)}</span>
                </div>
                <div className="lm-track" style={{ height: 4 }}>
                  <div className="lm-fill" style={{ width: `${Math.max(4, c.sharePct)}%`, background: c.color }} />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <FilterSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        onChange={handleFilterChange}
        onReset={() => { setFilters(DEFAULT_FILTERS); setQuickTab('all') }}
        monthsAvailable={monthsAvailable}
        customCats={customCats}
        showLedger={false}
        resultCount={filteredRows.length}
      />
      <CustomizeDrawer open={customizeOpen} onClose={() => setCustomizeOpen(false)} settings={settings} userId={user?.id} />
      <EditExpenseSheet row={editingRow} open={!!editingRow} onClose={() => setEditingRow(null)} userId={user?.id} customCats={customCats} accounts={accounts} onChanged={loadAll} />
    </div>
  )
}
