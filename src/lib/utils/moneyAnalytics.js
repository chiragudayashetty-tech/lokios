// Pure analytics engine for LokiOS Money OS Insights & Today Dashboard.
import { getLocalDateStr } from '@/lib/utils/dates'
import { isExcludedFromDaily, getCategoryById } from '@/lib/utils/budget'

export const isIncome = (r) => r?.tx_type === 'income' || r?.category === 'income' || r?.category === 'salary'
export const isTransfer = (r) => r?.tx_type === 'transfer'

export function cleanDesc(r) {
  return String(r?.merchant || r?.description || '')
    .replace(/\s*\[[^\]]*\]/g, '')
    .trim()
}

export function daysInMonth(ym) {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

export function prevMonthKey(ym) {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 2, 15)
  return getLocalDateStr(d).slice(0, 7)
}

export function shiftDate(dateStr, days) {
  const d = new Date(`${dateStr}T12:00:00`)
  d.setDate(d.getDate() + days)
  return getLocalDateStr(d)
}

/** 7-day circular spend rings (Mon -> Sun or last 7 days ending today). */
export function buildWeekRings(logs, dailyLimit, today = getLocalDateStr()) {
  const byDay = new Map()
  for (const r of logs) {
    if (isIncome(r) || isTransfer(r) || isExcludedFromDaily(r)) continue
    byDay.set(r.date, (byDay.get(r.date) || 0) + (Number(r.amount) || 0))
  }
  const letters = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
  const out = []
  for (let i = 6; i >= 0; i--) {
    const date = shiftDate(today, -i)
    const dt = new Date(`${date}T12:00:00`)
    const spent = byDay.get(date) || 0
    const pct = dailyLimit > 0 ? Math.min(1, spent / dailyLimit) : 0
    out.push({
      date,
      dayNum: dt.getDate(),
      letter: letters[dt.getDay()],
      spent,
      pct,
      over: dailyLimit > 0 && spent > dailyLimit,
      isToday: date === today,
    })
  }
  return out
}

/** Cumulative month spend pace curve + projection. */
export function buildMonthlyPace(logs, monthlyBudget, month, today = getLocalDateStr()) {
  const totalDays = daysInMonth(month)
  const isCurrent = month === today.slice(0, 7)
  const elapsed = isCurrent ? Math.max(1, Number(today.slice(8, 10))) : totalDays
  const remainingDays = Math.max(0, totalDays - elapsed)

  const dailySpend = new Array(totalDays + 1).fill(0)
  let spentTotal = 0
  let incomeTotal = 0
  for (const r of logs) {
    if (!String(r.date || '').startsWith(month)) continue
    const amt = Number(r.amount) || 0
    if (isTransfer(r)) continue
    if (isIncome(r)) {
      incomeTotal += amt
    } else {
      spentTotal += amt
      const day = Math.min(totalDays, Math.max(1, Number(String(r.date).slice(8, 10))))
      dailySpend[day] += amt
    }
  }

  const points = []
  let cum = 0
  for (let d = 1; d <= elapsed; d++) {
    cum += dailySpend[d]
    points.push({ day: d, actual: cum, pace: (monthlyBudget / totalDays) * d })
  }
  const avgPerDay = spentTotal / elapsed
  const projected = isCurrent ? Math.round(spentTotal + avgPerDay * remainingDays) : Math.round(spentTotal)
  const projectedDelta = monthlyBudget - projected // positive = under budget
  const safePerDay = remainingDays > 0 ? Math.max(0, Math.round((monthlyBudget - spentTotal) / remainingDays)) : 0

  return {
    month,
    totalDays,
    elapsed,
    remainingDays,
    spentTotal: Math.round(spentTotal),
    incomeTotal: Math.round(incomeTotal),
    monthlyBudget,
    avgPerDay: Math.round(avgPerDay),
    projected,
    projectedDelta,
    safePerDay,
    points,
    pctUsed: monthlyBudget > 0 ? Math.min(100, Math.round((spentTotal / monthlyBudget) * 100)) : 0,
    overBudget: monthlyBudget > 0 && spentTotal > monthlyBudget,
    remainingBudget: Math.round(monthlyBudget - spentTotal),
  }
}

/** Category breakdown with month-over-month % delta and per-category budgets. */
export function buildCategoryBreakdown(logs, month, customCats = [], catBudgets = []) {
  const prev = prevMonthKey(month)
  const curMap = new Map()
  const prevMap = new Map()
  const budgetMap = new Map()
  for (const b of catBudgets) {
    if ((b.scope || 'personal') === 'personal') budgetMap.set(b.category_id, Number(b.monthly_limit) || 0)
  }

  for (const r of logs) {
    if (isIncome(r) || isTransfer(r)) continue
    const cid = r.category === 'utilities' ? 'subscriptions' : (r.category || 'other')
    const amt = Number(r.amount) || 0
    if (String(r.date || '').startsWith(month)) curMap.set(cid, (curMap.get(cid) || 0) + amt)
    else if (String(r.date || '').startsWith(prev)) prevMap.set(cid, (prevMap.get(cid) || 0) + amt)
  }

  const total = [...curMap.values()].reduce((s, v) => s + v, 0)
  const allIds = new Set([...curMap.keys(), ...budgetMap.keys()])
  const rows = [...allIds].map((id) => {
    const custom = customCats.find((c) => c.slug === id)
    const base = getCategoryById(id)
    const label = custom?.label || base?.shortLabel || id
    const color = custom?.color || base?.color || '#94a3b8'
    const amount = Math.round(curMap.get(id) || 0)
    const prevAmount = Math.round(prevMap.get(id) || 0)
    const deltaPct = prevAmount > 0 ? Math.round(((amount - prevAmount) / prevAmount) * 100) : (amount > 0 ? null : 0)
    const sharePct = total > 0 ? Math.round((amount / total) * 1000) / 10 : 0
    const budget = budgetMap.get(id) || 0
    const remaining = budget > 0 ? budget - amount : null
    return { id, label, color, amount, prevAmount, deltaPct, sharePct, budget, remaining }
  }).sort((a, b) => b.amount - a.amount)

  return { total: Math.round(total), rows }
}

/** 6-month spending & business trend bars. */
export function buildSixMonthTrend(logs, bizLogs = [], today = getLocalDateStr()) {
  const base = new Date(`${today.slice(0, 7)}-15T12:00:00`)
  const months = []
  for (let i = 5; i >= 0; i--) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 15)
    const ym = getLocalDateStr(d).slice(0, 7)
    const label = d.toLocaleDateString('en-IN', { month: 'short' })
    let personal = 0, income = 0, biz = 0
    for (const r of logs) {
      if (!String(r.date || '').startsWith(ym) || isTransfer(r)) continue
      if (isIncome(r)) income += Number(r.amount) || 0
      else personal += Number(r.amount) || 0
    }
    for (const r of bizLogs) {
      if (String(r.date || '').startsWith(ym)) biz += Number(r.amount) || 0
    }
    months.push({ ym, label, personal: Math.round(personal), income: Math.round(income), biz: Math.round(biz) })
  }
  return months
}

export function buildTopMerchants(logs, month, limit = 6) {
  const map = new Map()
  for (const r of logs) {
    if (!String(r.date || '').startsWith(month) || isIncome(r) || isTransfer(r)) continue
    const name = cleanDesc(r) || getCategoryById(r.category)?.shortLabel || 'Expense'
    const key = name.toLowerCase()
    const cur = map.get(key) || { name, amount: 0, count: 0, category: r.category }
    cur.amount += Number(r.amount) || 0
    cur.count += 1
    map.set(key, cur)
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount).slice(0, limit)
}

/** Generate smart, honest insights directly from real user data. */
export function generateInsights({ logs, bizLogs = [], subs = [], accounts = [], settings, today = getLocalDateStr() }) {
  const insights = []
  const month = today.slice(0, 7)
  const prev = prevMonthKey(month)
  const pace = buildMonthlyPace(logs, settings.monthlyBudget || 30000, month, today)
  const catCur = buildCategoryBreakdown(logs, month)

  // 1. Over-usual category alert
  for (const c of catCur.rows) {
    if (c.amount >= 500 && c.prevAmount > 0 && c.amount > c.prevAmount * 1.2) {
      const diff = c.amount - c.prevAmount
      insights.push({
        id: `cat-over-${c.id}`,
        tone: 'warn',
        title: `${c.label} ₹${diff.toLocaleString('en-IN')} over last month`,
        sub: `${c.deltaPct}% higher than ${prev}`,
        href: `/history?category=${c.id}&month=${month}`,
        action: 'See',
      })
      break
    }
  }

  // 2. Upcoming subscription/EMI within 5 days
  const upcoming = subs.filter((s) => s.active && s.next_charge_date).map((s) => ({
    ...s,
    days: Math.round((new Date(`${s.next_charge_date}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000),
  })).filter((s) => s.days >= 0 && s.days <= 5).sort((a, b) => a.days - b.days)
  if (upcoming.length > 0) {
    const s = upcoming[0]
    insights.push({
      id: `sub-${s.id}`,
      tone: 'info',
      title: `Upcoming: ${s.name} ₹${Math.round(Number(s.amount)).toLocaleString('en-IN')}`,
      sub: s.days === 0 ? 'Due today' : s.days === 1 ? 'Due tomorrow' : `Due in ${s.days} days`,
      href: '/accounts?tab=bills',
      action: 'Review',
    })
  }

  // 3. High credit card utilization
  for (const a of accounts) {
    if (a.type === 'credit_card' && Number(a.credit_limit) > 0) {
      const util = Math.round((Math.abs(Number(a.balance) || 0) / Number(a.credit_limit)) * 100)
      if (util >= 30) {
        insights.push({
          id: `cc-${a.id}`,
          tone: 'warn',
          title: `${a.name} at ${util}% limit`,
          sub: `Try keeping utilization below 30%`,
          href: '/accounts',
          action: 'Check',
        })
        break
      }
    }
  }

  // 4. Pace projection
  if (pace.spentTotal > 0 && settings.monthlyBudget > 0) {
    if (pace.projectedDelta >= 0) {
      insights.push({
        id: 'pace-good',
        tone: 'good',
        title: `On pace for ₹${pace.projectedDelta.toLocaleString('en-IN')} under budget`,
        sub: `Projected ${month} total: ₹${pace.projected.toLocaleString('en-IN')}`,
        href: '/insights',
        action: 'Insights',
      })
    } else {
      insights.push({
        id: 'pace-over',
        tone: 'warn',
        title: `Pace is ₹${Math.abs(pace.projectedDelta).toLocaleString('en-IN')} above budget`,
        sub: `Keep daily spend near ₹${pace.safePerDay.toLocaleString('en-IN')}`,
        href: '/insights',
        action: 'Insights',
      })
    }
  }

  // 5. Business spend note
  const bizMonthTotal = bizLogs.filter((r) => String(r.date || '').startsWith(month)).reduce((s, r) => s + (Number(r.amount) || 0), 0)
  if (bizMonthTotal > 0) {
    insights.push({
      id: 'biz-month',
      tone: 'info',
      title: `Business spend: ₹${Math.round(bizMonthTotal).toLocaleString('en-IN')} this month`,
      sub: 'Kept separate from personal budget',
      href: '/business',
      action: 'Open',
    })
  }

  return insights.slice(0, 4)
}
