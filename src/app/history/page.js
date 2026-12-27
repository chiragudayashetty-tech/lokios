'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Search, SlidersHorizontal, Download, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react'
import { useOSSlice } from '@/lib/context/OSContext'
import { BUDGET_CATEGORIES, fetchBudgetLogs, getCategoryById, isExcludedFromDaily, exportRowsToCsv } from '@/lib/utils/budget'
import { fetchBusinessExpenses, bizCategory } from '@/lib/utils/businessExpenses'
import { fetchMoneyExtras, formatPaymentMode, PAYMENT_MODE_LABELS } from '@/lib/utils/accounts'
import { cleanDesc, isIncome } from '@/lib/utils/moneyAnalytics'
import { formatMoney } from '@/lib/utils/money'
import CategoryIcon from '@/components/budget/CategoryIcon'
import EditExpenseSheet from '@/components/budget/EditExpenseSheet'

const PAGE_SIZE = 20

const PRESETS = [
  { id: 'all', label: 'All entries', patch: { ledger: 'all', txType: 'all', categories: [], minAmt: '', maxAmt: '', scopeFlag: 'all', mode: 'all' } },
  { id: 'big', label: 'Big (>₹1,000)', patch: { minAmt: '1000', maxAmt: '', txType: 'expense' } },
  { id: 'food', label: 'Food & Dining', patch: { categories: ['food'], ledger: 'personal' } },
  { id: 'subs', label: 'Bills & Subs', patch: { scopeFlag: 'excluded', ledger: 'personal' } },
  { id: 'biz', label: 'Business only', patch: { ledger: 'business', categories: [] } },
  { id: 'income', label: 'Income only', patch: { txType: 'income', ledger: 'personal' } },
]

export default function HistoryPage() {
  const { user } = useOSSlice('auth')
  const [personalLogs, setPersonalLogs] = useState([])
  const [bizLogs, setBizLogs] = useState([])
  const [customCats, setCustomCats] = useState([])
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(true)

  // Filters
  const [query, setQuery] = useState('')
  const [showFilters, setShowFilters] = useState(true)
  const [month, setMonth] = useState(() => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('month') || 'all' : 'all'))
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [ledger, setLedger] = useState('all') // all | personal | business
  const [txType, setTxType] = useState('all') // all | expense | income
  const [categories, setCategories] = useState(() => {
    if (typeof window === 'undefined') return []
    const c = new URLSearchParams(window.location.search).get('category')
    return c ? [c] : []
  })
  const [mode, setMode] = useState('all')
  const [scopeFlag, setScopeFlag] = useState('all') // all | daily | excluded
  const [minAmt, setMinAmt] = useState('')
  const [maxAmt, setMaxAmt] = useState('')
  const [sortBy, setSortBy] = useState('date_desc') // date_desc | date_asc | amt_desc | amt_asc
  const [page, setPage] = useState(1)
  const [editingRow, setEditingRow] = useState(null)

  const loadAll = useCallback(async () => {
    if (!user?.id) return
    try {
      const [p, b, ex] = await Promise.all([
        fetchBudgetLogs(user.id),
        fetchBusinessExpenses(user.id),
        fetchMoneyExtras(user.id),
      ])
      setPersonalLogs(p || [])
      setBizLogs(b?.rows || [])
      setCustomCats(ex.customCats || [])
      setAccounts(ex.accounts || [])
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
    ]).then(([p, b, ex]) => {
      if (!active) return
      setPersonalLogs(p || [])
      setBizLogs(b?.rows || [])
      setCustomCats(ex.customCats || [])
      setAccounts(ex.accounts || [])
      setLoading(false)
    }).catch(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user])

  useEffect(() => {
    const h = () => loadAll()
    window.addEventListener('lokios:money-changed', h)
    return () => window.removeEventListener('lokios:money-changed', h)
  }, [loadAll])

  // Unify personal + business for clean filtering
  const unified = useMemo(() => {
    const p = personalLogs.map((r) => ({ ...r, _ledger: 'personal', _inc: isIncome(r) }))
    const b = bizLogs.map((r) => ({
      ...r,
      _ledger: 'business',
      _inc: false,
      merchant: r.vendor || r.description || '',
      tx_type: 'expense',
    }))
    return [...p, ...b]
  }, [personalLogs, bizLogs])

  const monthsAvailable = useMemo(() => {
    const set = new Set()
    for (const r of unified) if (r.date) set.add(String(r.date).slice(0, 7))
    return [...set].sort().reverse()
  }, [unified])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const min = minAmt !== '' ? parseFloat(minAmt) : null
    const max = maxAmt !== '' ? parseFloat(maxAmt) : null

    const out = unified.filter((r) => {
      if (ledger !== 'all' && r._ledger !== ledger) return false
      if (txType === 'income' && !r._inc) return false
      if (txType === 'expense' && r._inc) return false
      if (month !== 'all' && !String(r.date || '').startsWith(month)) return false
      if (dateFrom && r.date < dateFrom) return false
      if (dateTo && r.date > dateTo) return false
      if (categories.length > 0) {
        const cid = r.category === 'utilities' ? 'subscriptions' : (r.category || 'other')
        if (!categories.includes(cid)) return false
      }
      if (mode !== 'all' && String(r.payment_mode || '').toLowerCase() !== mode) return false
      if (scopeFlag === 'daily' && (r._ledger !== 'personal' || isExcludedFromDaily(r))) return false
      if (scopeFlag === 'excluded' && (r._ledger !== 'personal' || !isExcludedFromDaily(r))) return false
      const amt = Number(r.amount) || 0
      if (min != null && !Number.isNaN(min) && amt < min) return false
      if (max != null && !Number.isNaN(max) && amt > max) return false
      if (q) {
        const hay = `${r.merchant || ''} ${r.description || ''} ${r.category || ''} ${r.custom_category || ''} ${r.payment_mode || ''} ${r.amount || ''} ${(r.tags || []).join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    out.sort((a, b) => {
      if (sortBy === 'date_asc') return String(a.date).localeCompare(String(b.date))
      if (sortBy === 'amt_desc') return Number(b.amount) - Number(a.amount)
      if (sortBy === 'amt_asc') return Number(a.amount) - Number(b.amount)
      return String(b.date).localeCompare(String(a.date)) || String(b.created_at || '').localeCompare(String(a.created_at || ''))
    })
    return out
  }, [unified, query, ledger, txType, month, dateFrom, dateTo, categories, mode, scopeFlag, minAmt, maxAmt, sortBy])

  const stats = useMemo(() => {
    let spent = 0, received = 0
    for (const r of filtered) {
      if (r._inc) received += Number(r.amount) || 0
      else spent += Number(r.amount) || 0
    }
    const avg = filtered.length > 0 ? Math.round((spent + received) / filtered.length) : 0
    return { count: filtered.length, spent: Math.round(spent), received: Math.round(received), avg }
  }, [filtered])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const curPage = Math.min(page, totalPages)
  const pageRows = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE)

  // Group current page by date
  const grouped = useMemo(() => {
    const map = new Map()
    for (const r of pageRows) {
      if (!map.has(r.date)) map.set(r.date, { date: r.date, total: 0, rows: [] })
      const g = map.get(r.date)
      g.rows.push(r)
      g.total += r._inc ? (Number(r.amount) || 0) : -(Number(r.amount) || 0)
    }
    return [...map.values()]
  }, [pageRows])

  const toggleCat = (id) => {
    setPage(1)
    setCategories((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])
  }

  const resetFilters = () => {
    setQuery(''); setMonth('all'); setDateFrom(''); setDateTo('')
    setLedger('all'); setTxType('all'); setCategories([]); setMode('all')
    setScopeFlag('all'); setMinAmt(''); setMaxAmt(''); setSortBy('date_desc'); setPage(1)
  }

  const applyPreset = (p) => {
    resetFilters()
    if (p.patch.ledger) setLedger(p.patch.ledger)
    if (p.patch.txType) setTxType(p.patch.txType)
    if (p.patch.categories) setCategories(p.patch.categories)
    if (p.patch.minAmt !== undefined) setMinAmt(p.patch.minAmt)
    if (p.patch.maxAmt !== undefined) setMaxAmt(p.patch.maxAmt)
    if (p.patch.scopeFlag) setScopeFlag(p.patch.scopeFlag)
    if (p.patch.mode) setMode(p.patch.mode)
  }

  const handleExport = () => {
    exportRowsToCsv(`lokios-filtered-${new Date().toISOString().slice(0, 10)}.csv`, filtered, [
      { label: 'ledger', key: '_ledger' },
      { label: 'date', key: 'date' },
      { label: 'type', get: (r) => (r._inc ? 'income' : 'expense') },
      { label: 'amount', key: 'amount' },
      { label: 'category', key: 'category' },
      { label: 'merchant', key: 'merchant' },
      { label: 'description', key: 'description' },
      { label: 'payment_mode', key: 'payment_mode' },
      { label: 'tags', key: 'tags' },
    ])
  }

  const allFilterCats = [
    ...BUDGET_CATEGORIES.filter((c) => c.id !== 'income' && c.id !== 'salary'),
    ...customCats.map((c) => ({ id: c.slug, shortLabel: c.label, color: c.color })),
  ]

  return (
    <div className="page-container space-y-4">
      <header className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">Payments</h1>
          <p className="text-xs text-zinc-400">Filter by category, date, payment mode, amount, or ledger</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={handleExport} className="lm-btn-ghost" title="Export filtered CSV">
            <Download size={14} /> CSV
          </button>
          <button type="button" onClick={() => setShowFilters((s) => !s)} className={`lm-btn-ghost ${showFilters ? 'border-[var(--lm-accent)]' : ''}`}>
            <SlidersHorizontal size={14} /> Filters
          </button>
        </div>
      </header>

      {/* Search bar */}
      <div className="relative">
        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input
          className="lm-input pl-10"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPage(1) }}
          placeholder="Search a shop, amount, category, tag, or UPI mode…"
        />
      </div>

      {/* Quick Saved Presets */}
      <div className="lm-scroll-x">
        {PRESETS.map((p) => (
          <button key={p.id} type="button" onClick={() => applyPreset(p)} className="lm-chip">
            {p.label}
          </button>
        ))}
        <button type="button" onClick={resetFilters} className="lm-chip text-zinc-400">
          <RotateCcw size={12} /> Reset
        </button>
      </div>

      {/* Collapsible Multi-Facet Filter Panel */}
      {showFilters && (
        <section className="lm-card space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select className="lm-select" value={month} onChange={(e) => { setMonth(e.target.value); setPage(1) }}>
              <option value="all">All months</option>
              {monthsAvailable.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <select className="lm-select" value={ledger} onChange={(e) => { setLedger(e.target.value); setPage(1) }}>
              <option value="all">Personal + Business</option>
              <option value="personal">Personal only</option>
              <option value="business">Business only</option>
            </select>
            <select className="lm-select" value={txType} onChange={(e) => { setTxType(e.target.value); setPage(1) }}>
              <option value="all">All types</option>
              <option value="expense">Spent only</option>
              <option value="income">Received only</option>
            </select>
            <select className="lm-select" value={mode} onChange={(e) => { setMode(e.target.value); setPage(1) }}>
              <option value="all">All payment modes</option>
              {Object.entries(PAYMENT_MODE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input className="lm-input" type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1) }} title="From date" />
            <input className="lm-input" type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1) }} title="To date" />
            <input className="lm-input num" type="number" placeholder="Min ₹" value={minAmt} onChange={(e) => { setMinAmt(e.target.value); setPage(1) }} />
            <input className="lm-input num" type="number" placeholder="Max ₹" value={maxAmt} onChange={(e) => { setMaxAmt(e.target.value); setPage(1) }} />
            <select className="lm-select col-span-2 sm:col-span-1" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="date_desc">Newest first</option>
              <option value="date_asc">Oldest first</option>
              <option value="amt_desc">Highest amount</option>
              <option value="amt_asc">Lowest amount</option>
            </select>
          </div>

          <div className="lm-scroll-x">
            {allFilterCats.map((c) => (
              <button key={c.id} type="button" onClick={() => toggleCat(c.id)} className={`lm-chip ${categories.includes(c.id) ? 'is-active' : ''}`}>
                <span className="w-2 h-2 rounded-full" style={{ background: categories.includes(c.id) ? '#041108' : c.color }} />
                {c.shortLabel}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {[['all', 'All scopes'], ['daily', 'Daily allowance only'], ['excluded', 'Bills / excluded only']].map(([v, l]) => (
              <button key={v} type="button" onClick={() => { setScopeFlag(v); setPage(1) }} className={`lm-chip ${scopeFlag === v ? 'is-active' : ''}`}>{l}</button>
            ))}
          </div>
        </section>
      )}

      {/* Filter Summary Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="lm-card py-3 px-4">
          <div className="text-[11px] text-zinc-400">Matches</div>
          <div className="text-lg font-bold text-white num">{stats.count}</div>
        </div>
        <div className="lm-card py-3 px-4">
          <div className="text-[11px] text-zinc-400">Spent</div>
          <div className="text-lg font-bold text-white num">{formatMoney(stats.spent)}</div>
        </div>
        <div className="lm-card py-3 px-4">
          <div className="text-[11px] text-zinc-400">Received</div>
          <div className="text-lg font-bold text-emerald-400 num">{formatMoney(stats.received)}</div>
        </div>
        <div className="lm-card py-3 px-4">
          <div className="text-[11px] text-zinc-400">Average</div>
          <div className="text-lg font-bold text-white num">{formatMoney(stats.avg)}</div>
        </div>
      </section>

      {/* Paginated Grouped Timeline */}
      <section className="lm-card space-y-4">
        {loading ? (
          <div className="py-10 text-center text-xs text-zinc-500">Loading history…</div>
        ) : grouped.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500">No transactions match these filters.</div>
        ) : (
          grouped.map((g) => (
            <div key={g.date} className="space-y-1">
              <div className="flex items-center justify-between px-2 pb-1 border-b border-white/[0.06]">
                <span className="text-xs font-bold text-zinc-300">
                  {new Date(`${g.date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
                <span className={`text-xs font-bold num ${g.total >= 0 ? 'text-emerald-400' : 'text-zinc-400'}`}>
                  {g.total >= 0 ? '+' : ''}{formatMoney(g.total)}
                </span>
              </div>
              {g.rows.map((row) => {
                const isBiz = row._ledger === 'business'
                const cat = isBiz ? bizCategory(row.category) : getCategoryById(row.category, customCats)
                return (
                  <button
                    key={`${row._ledger}-${row.id}`}
                    type="button"
                    onClick={() => { if (!isBiz) setEditingRow(row) }}
                    className="lm-tx-row"
                    style={{ cursor: isBiz ? 'default' : 'pointer' }}
                  >
                    <div className="lm-tx-icon" style={{ background: `${cat.color || '#64748b'}24` }}>
                      <CategoryIcon name={cat.icon} size={16} color={cat.color} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{cleanDesc(row) || cat.shortLabel || cat.label}</div>
                      <div className="text-[11px] text-zinc-400 flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span>{cat.shortLabel || cat.label}</span>
                        {isBiz && <span className="lm-badge lm-badge-accent">Business</span>}
                        {row.payment_mode && <span className="lm-badge">{formatPaymentMode(row.payment_mode)}</span>}
                        {row.source && row.source !== 'manual' && <span className="lm-badge">{row.source.replace('_', ' ')}</span>}
                      </div>
                    </div>
                    <div className={`text-sm font-bold num shrink-0 ${row._inc ? 'text-emerald-400' : 'text-white'}`}>
                      {row._inc ? '+' : ''}{formatMoney(row.amount)}
                    </div>
                  </button>
                )
              })}
            </div>
          ))
        )}

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-3 border-t border-white/[0.06]">
            <button type="button" disabled={curPage <= 1} onClick={() => setPage((p) => p - 1)} className="lm-btn-ghost disabled:opacity-40">
              <ChevronLeft size={14} /> Prev
            </button>
            <span className="text-xs text-zinc-400 num">Page {curPage} of {totalPages}</span>
            <button type="button" disabled={curPage >= totalPages} onClick={() => setPage((p) => p + 1)} className="lm-btn-ghost disabled:opacity-40">
              Next <ChevronRight size={14} />
            </button>
          </div>
        )}
      </section>

      <EditExpenseSheet row={editingRow} open={!!editingRow} onClose={() => setEditingRow(null)} userId={user?.id} customCats={customCats} accounts={accounts} onChanged={loadAll} />
    </div>
  )
}
