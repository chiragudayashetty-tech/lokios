'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Search, SlidersHorizontal, Download, ChevronLeft, ChevronRight } from 'lucide-react'
import { useOSSlice } from '@/lib/context/OSContext'
import { fetchBudgetLogs, getCategoryById, isExcludedFromDaily, exportRowsToCsv } from '@/lib/utils/budget'
import { fetchBusinessExpenses, bizCategory } from '@/lib/utils/businessExpenses'
import { fetchMoneyExtras, formatPaymentMode } from '@/lib/utils/accounts'
import { cleanDesc, isIncome } from '@/lib/utils/moneyAnalytics'
import { formatMoney } from '@/lib/utils/money'
import CategoryIcon from '@/components/budget/CategoryIcon'
import EditExpenseSheet from '@/components/budget/EditExpenseSheet'
import FilterSheet from '@/components/budget/FilterSheet'

const PAGE_SIZE = 20

const EMPTY_FILTERS = {
  month: 'all', dateFrom: '', dateTo: '', ledger: 'all', txType: 'all',
  categories: [], mode: 'all', scopeFlag: 'all', minAmt: '', maxAmt: '', sortBy: 'date_desc',
}

export default function HistoryPage() {
  const { user } = useOSSlice('auth')
  const [personalLogs, setPersonalLogs] = useState([])
  const [bizLogs, setBizLogs] = useState([])
  const [customCats, setCustomCats] = useState([])
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(true)

  const [query, setQuery] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [filters, setFilters] = useState(() => {
    if (typeof window === 'undefined') return EMPTY_FILTERS
    const sp = new URLSearchParams(window.location.search)
    return {
      ...EMPTY_FILTERS,
      month: sp.get('month') || 'all',
      categories: sp.get('category') ? [sp.get('category')] : [],
      ledger: sp.get('ledger') || 'all',
    }
  })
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

  const unified = useMemo(() => {
    const p = personalLogs.map((r) => ({ ...r, _ledger: 'personal', _inc: isIncome(r) }))
    const b = bizLogs.map((r) => ({ ...r, _ledger: 'business', _inc: false, merchant: r.vendor || r.description || '', tx_type: 'expense' }))
    return [...p, ...b]
  }, [personalLogs, bizLogs])

  const monthsAvailable = useMemo(() => {
    const set = new Set()
    for (const r of unified) if (r.date) set.add(String(r.date).slice(0, 7))
    return [...set].sort().reverse()
  }, [unified])

  const activeCount = useMemo(() => {
    let n = 0
    if (filters.month !== 'all') n++
    if (filters.dateFrom || filters.dateTo) n++
    if (filters.ledger !== 'all') n++
    if (filters.txType !== 'all') n++
    if (filters.categories.length) n += filters.categories.length
    if (filters.mode !== 'all') n++
    if (filters.scopeFlag !== 'all') n++
    if (filters.minAmt || filters.maxAmt) n++
    return n
  }, [filters])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const min = filters.minAmt !== '' ? parseFloat(filters.minAmt) : null
    const max = filters.maxAmt !== '' ? parseFloat(filters.maxAmt) : null

    const out = unified.filter((r) => {
      if (filters.ledger !== 'all' && r._ledger !== filters.ledger) return false
      if (filters.txType === 'income' && !r._inc) return false
      if (filters.txType === 'expense' && r._inc) return false
      if (filters.month !== 'all' && !String(r.date || '').startsWith(filters.month)) return false
      if (filters.dateFrom && r.date < filters.dateFrom) return false
      if (filters.dateTo && r.date > filters.dateTo) return false
      if (filters.categories.length > 0) {
        const cid = r.category === 'utilities' ? 'subscriptions' : (r.category || 'other')
        if (!filters.categories.includes(cid)) return false
      }
      if (filters.mode !== 'all' && String(r.payment_mode || '').toLowerCase() !== filters.mode) return false
      if (filters.scopeFlag === 'daily' && (r._ledger !== 'personal' || isExcludedFromDaily(r))) return false
      if (filters.scopeFlag === 'excluded' && (r._ledger !== 'personal' || !isExcludedFromDaily(r))) return false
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
      if (filters.sortBy === 'date_asc') return String(a.date).localeCompare(String(b.date))
      if (filters.sortBy === 'amt_desc') return Number(b.amount) - Number(a.amount)
      if (filters.sortBy === 'amt_asc') return Number(a.amount) - Number(b.amount)
      return String(b.date).localeCompare(String(a.date)) || String(b.created_at || '').localeCompare(String(a.created_at || ''))
    })
    return out
  }, [unified, query, filters])

  const stats = useMemo(() => {
    let spent = 0, received = 0
    for (const r of filtered) {
      if (r._inc) received += Number(r.amount) || 0
      else spent += Number(r.amount) || 0
    }
    return { count: filtered.length, spent: Math.round(spent), received: Math.round(received) }
  }, [filtered])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const curPage = Math.min(page, totalPages)
  const pageRows = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE)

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

  const updateFilters = (patch) => {
    setPage(1)
    setFilters((prev) => ({ ...prev, ...patch }))
  }

  const handleExport = () => {
    exportRowsToCsv(`lokios-filtered-${new Date().toISOString().slice(0, 10)}.csv`, filtered, [
      { label: 'ledger', key: '_ledger' }, { label: 'date', key: 'date' },
      { label: 'type', get: (r) => (r._inc ? 'income' : 'expense') },
      { label: 'amount', key: 'amount' }, { label: 'category', key: 'category' },
      { label: 'merchant', key: 'merchant' }, { label: 'payment_mode', key: 'payment_mode' },
    ])
  }

  return (
    <div className="page-container space-y-3">
      {/* Ultra-compact top bar: Title + Search + Filter Circle + CSV Circle */}
      <header className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            className="lm-input pl-9 py-2.5"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setPage(1) }}
            placeholder="Search payments…"
          />
        </div>
        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          className={`lm-circle-btn ${activeCount > 0 ? 'is-active' : ''}`}
          aria-label="Open filters"
        >
          <SlidersHorizontal size={16} />
          {activeCount > 0 && <span className="lm-circle-dot">{activeCount}</span>}
        </button>
        <button type="button" onClick={handleExport} className="lm-circle-btn" aria-label="Export CSV" title="Export CSV">
          <Download size={16} />
        </button>
      </header>

      {/* Single Compact Summary Strip (NO huge tall boxes!) */}
      <div className="grid grid-cols-3 gap-2">
        <div className="lm-card py-2.5 px-3 text-center">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Items</div>
          <div className="text-base font-extrabold text-white num">{stats.count}</div>
        </div>
        <div className="lm-card py-2.5 px-3 text-center">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Spent</div>
          <div className="text-base font-extrabold text-white num">{formatMoney(stats.spent)}</div>
        </div>
        <div className="lm-card py-2.5 px-3 text-center">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">In</div>
          <div className="text-base font-extrabold text-emerald-400 num">{formatMoney(stats.received)}</div>
        </div>
      </div>

      {/* Transactions immediately above the fold */}
      <section className="lm-card space-y-3">
        {loading ? (
          <div className="py-8 text-center text-xs text-slate-400">Loading history…</div>
        ) : grouped.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <p className="text-xs text-slate-400">No transactions match.</p>
            {activeCount > 0 && <button type="button" onClick={() => { setFilters(EMPTY_FILTERS); setPage(1) }} className="lm-chip">Reset filters</button>}
          </div>
        ) : (
          grouped.map((g) => (
            <div key={g.date} className="space-y-0.5">
              <div className="flex items-center justify-between px-1 pb-1 border-b border-white/[0.06]">
                <span className="text-[11px] font-bold text-slate-300">
                  {new Date(`${g.date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
                </span>
                <span className={`text-[11px] font-bold num ${g.total >= 0 ? 'text-emerald-400' : 'text-slate-400'}`}>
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
                      <CategoryIcon name={cat.icon} size={15} color={cat.color} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{cleanDesc(row) || cat.shortLabel || cat.label}</div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-1.5 truncate">
                        <span>{cat.shortLabel || cat.label}</span>
                        {isBiz && <span className="lm-badge lm-badge-accent">Biz</span>}
                        {row.payment_mode && <span className="lm-badge">{formatPaymentMode(row.payment_mode)}</span>}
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

        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
            <button type="button" disabled={curPage <= 1} onClick={() => setPage((p) => p - 1)} className="lm-btn-ghost py-1.5 px-3 disabled:opacity-40">
              <ChevronLeft size={14} /> Prev
            </button>
            <span className="text-xs text-slate-400 num">{curPage} / {totalPages}</span>
            <button type="button" disabled={curPage >= totalPages} onClick={() => setPage((p) => p + 1)} className="lm-btn-ghost py-1.5 px-3 disabled:opacity-40">
              Next <ChevronRight size={14} />
            </button>
          </div>
        )}
      </section>

      <FilterSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        onChange={updateFilters}
        onReset={() => { setFilters(EMPTY_FILTERS); setPage(1) }}
        monthsAvailable={monthsAvailable}
        customCats={customCats}
      />
      <EditExpenseSheet row={editingRow} open={!!editingRow} onClose={() => setEditingRow(null)} userId={user?.id} customCats={customCats} accounts={accounts} onChanged={loadAll} />
    </div>
  )
}
