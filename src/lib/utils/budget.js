// Budget utilities, categories, CRUD, CSV export, and offline sync handlers
import { createClient } from '@/lib/supabase/client'
import { enqueue, dequeue, isOffline, getQueue, registerOfflineHandler } from '@/lib/utils/offlineQueue'
import { getLocalDateStr } from '@/lib/utils/dates'

export const BUDGET_CATEGORIES = [
  { id: 'food', label: 'Food & Dining', shortLabel: 'Food', icon: 'Utensils', color: '#f59e0b', bgColor: 'rgba(245, 158, 11, 0.15)', borderColor: 'rgba(245, 158, 11, 0.35)', description: 'Meals, coffee, snacks, dining out', defaultExcludeDaily: false },
  { id: 'groceries', label: 'Groceries & Essentials', shortLabel: 'Groceries', icon: 'ShoppingCart', color: '#10b981', bgColor: 'rgba(16, 185, 129, 0.15)', borderColor: 'rgba(16, 185, 129, 0.35)', description: 'Supermarket, provisions, vegetables, milk', defaultExcludeDaily: false },
  { id: 'transport', label: 'Transport & Commute', shortLabel: 'Transport', icon: 'Car', color: '#06b6d4', bgColor: 'rgba(6, 182, 212, 0.15)', borderColor: 'rgba(6, 182, 212, 0.35)', description: 'Metro, cab, fuel, bus, auto, parking', defaultExcludeDaily: false },
  { id: 'subscriptions', label: 'Subscriptions & Bills', shortLabel: 'Bills & Subs', icon: 'CreditCard', color: '#38bdf8', bgColor: 'rgba(56, 189, 248, 0.15)', borderColor: 'rgba(56, 189, 248, 0.35)', description: 'Wi-Fi, mobile, electricity, OTT, rent, EMIs', defaultExcludeDaily: true },
  { id: 'shopping', label: 'Shopping & Gear', shortLabel: 'Shopping', icon: 'ShoppingBag', color: '#ec4899', bgColor: 'rgba(236, 72, 153, 0.15)', borderColor: 'rgba(236, 72, 153, 0.35)', description: 'Clothes, electronics, accessories, gear', defaultExcludeDaily: false },
  { id: 'entertainment', label: 'Entertainment & Outings', shortLabel: 'Fun', icon: 'Film', color: '#f97316', bgColor: 'rgba(249, 115, 22, 0.15)', borderColor: 'rgba(249, 115, 22, 0.35)', description: 'Movies, gaming, parties, leisure', defaultExcludeDaily: false },
  { id: 'health', label: 'Health & Fitness', shortLabel: 'Health', icon: 'HeartPulse', color: '#ef4444', bgColor: 'rgba(239, 68, 68, 0.15)', borderColor: 'rgba(239, 68, 68, 0.35)', description: 'Supplements, medicine, doctor, clinic', defaultExcludeDaily: false },
  { id: 'learning', label: 'Learning & Books', shortLabel: 'Learning', icon: 'BookOpen', color: '#3b82f6', bgColor: 'rgba(59, 130, 246, 0.15)', borderColor: 'rgba(59, 130, 246, 0.35)', description: 'Courses, books, software tools', defaultExcludeDaily: false },
  { id: 'income', label: 'Income / Received', shortLabel: 'Income', icon: 'ArrowDownLeft', color: '#22c55e', bgColor: 'rgba(34, 197, 94, 0.15)', borderColor: 'rgba(34, 197, 94, 0.35)', description: 'Freelance, refunds, cashback, gifts', defaultExcludeDaily: true },
  { id: 'salary', label: 'Salary', shortLabel: 'Salary', icon: 'Landmark', color: '#16a34a', bgColor: 'rgba(22, 163, 74, 0.15)', borderColor: 'rgba(22, 163, 74, 0.35)', description: 'Monthly salary or stipend', defaultExcludeDaily: true },
  { id: 'other', label: 'Other & Custom', shortLabel: 'Other', icon: 'MoreHorizontal', color: '#94a3b8', bgColor: 'rgba(148, 163, 184, 0.15)', borderColor: 'rgba(148, 163, 184, 0.35)', description: 'Miscellaneous or custom expenses', defaultExcludeDaily: false },
]

const DEFAULT_DAILY_BUDGET = 1000

export function getCategoryById(id, customCats = []) {
  if (id === 'utilities') {
    return BUDGET_CATEGORIES.find((c) => c.id === 'subscriptions') || BUDGET_CATEGORIES[3]
  }
  const custom = customCats.find((c) => c.slug === id)
  if (custom) {
    return {
      id: custom.slug,
      label: custom.label,
      shortLabel: custom.label,
      icon: custom.icon || 'Tag',
      color: custom.color || '#10b981',
      bgColor: `${custom.color || '#10b981'}26`,
      borderColor: `${custom.color || '#10b981'}55`,
      defaultExcludeDaily: !!custom.exclude_daily,
      isCustom: true,
    }
  }
  return BUDGET_CATEGORIES.find((c) => c.id === id) || BUDGET_CATEGORIES[BUDGET_CATEGORIES.length - 1]
}

export function isExcludedFromDaily(log) {
  if (!log) return false
  if (log.tx_type === 'income' || log.tx_type === 'transfer' || log.category === 'income' || log.category === 'salary') return true
  if (typeof log.exclude_daily === 'boolean') return log.exclude_daily
  const customStr = (log.custom_category || '').toLowerCase()
  const descStr = (log.description || '').toLowerCase()
  if (customStr.includes('exclude_daily') || descStr.includes('[exclude_daily]')) return true
  if (customStr.includes('include_daily') || descStr.includes('[include_daily]')) return false
  if (log.category === 'subscriptions' || log.category === 'utilities') return true
  return false
}

function getLocalBudgetLogs(userId) {
  if (typeof window === 'undefined' || !userId) return []
  try {
    const raw = localStorage.getItem(`lokios_budget_logs_${userId}`)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveLocalBudgetLogs(userId, logs) {
  if (typeof window === 'undefined' || !userId) return
  try {
    localStorage.setItem(`lokios_budget_logs_${userId}`, JSON.stringify(logs))
  } catch {}
}

export function getLocalDailyBudget(userId) {
  if (typeof window === 'undefined' || !userId) return DEFAULT_DAILY_BUDGET
  try {
    const val = localStorage.getItem(`lokios_daily_budget_limit_${userId}`)
    const parsed = parseFloat(val)
    return !isNaN(parsed) && parsed > 0 ? parsed : DEFAULT_DAILY_BUDGET
  } catch {
    return DEFAULT_DAILY_BUDGET
  }
}

export function saveLocalDailyBudget(userId, amount) {
  if (typeof window === 'undefined' || !userId) return
  try {
    localStorage.setItem(`lokios_daily_budget_limit_${userId}`, String(amount))
  } catch {}
}

export async function fetchBudgetLogs(userId) {
  const localLogs = getLocalBudgetLogs(userId)
  if (!userId) return localLogs
  try {
    const supabase = createClient()
    const { data, error } = await supabase
      .from('budget_logs')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })

    if (error) return localLogs
    if (data) {
      const pending = getQueue().filter((op) => op.type === 'budget').map((op) => op.entry).filter((e) => !data.some((d) => d.id === e.id))
      const merged = [...pending, ...data]
      saveLocalBudgetLogs(userId, merged)
      return merged
    }
  } catch {
    return localLogs
  }
  return localLogs
}

export async function addBudgetExpense(userId, expense) {
  if (!userId) return null
  const localLogs = getLocalBudgetLogs(userId)

  const tx_type = ['expense', 'income', 'transfer'].includes(expense.tx_type)
    ? expense.tx_type
    : (expense.category === 'income' || expense.category === 'salary' ? 'income' : 'expense')

  const isExcluded = typeof expense.exclude_daily === 'boolean'
    ? expense.exclude_daily
    : (typeof expense.exclude_from_daily === 'boolean'
      ? expense.exclude_from_daily
      : (tx_type !== 'expense' || expense.category === 'subscriptions' || expense.category === 'utilities'))

  const newEntry = {
    id: expense.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'b_' + Date.now()),
    user_id: userId,
    date: expense.date || getLocalDateStr(new Date()),
    amount: Number(parseFloat(expense.amount).toFixed(2)),
    category: expense.category || (tx_type === 'income' ? 'income' : 'other'),
    custom_category: expense.custom_category || null,
    description: expense.description || expense.merchant || '',
    exclude_daily: isExcluded,
    tx_type,
    merchant: expense.merchant?.trim() || null,
    payment_mode: expense.payment_mode || null,
    account_id: expense.account_id || null,
    source: expense.source || 'manual',
    tags: Array.isArray(expense.tags) ? expense.tags : [],
    external_ref: expense.external_ref || null,
    created_at: new Date().toISOString(),
  }

  saveLocalBudgetLogs(userId, [newEntry, ...localLogs])

  if (isOffline()) {
    enqueue({ type: 'budget', key: `budget_${newEntry.id}`, entry: newEntry })
    return newEntry
  }

  try {
    const supabase = createClient()
    const { error: insertErr } = await supabase.from('budget_logs').insert(newEntry)
    if (insertErr) {
      // Fallback for older schema without new optional columns
      const legacy = {
        id: newEntry.id,
        user_id: userId,
        date: newEntry.date,
        amount: newEntry.amount,
        category: newEntry.category,
        custom_category: newEntry.custom_category,
        description: newEntry.description,
        exclude_daily: newEntry.exclude_daily,
        created_at: newEntry.created_at,
      }
      const { error: err2 } = await supabase.from('budget_logs').insert(legacy)
      if (err2) throw err2
    }
  } catch (e) {
    enqueue({ type: 'budget', key: `budget_${newEntry.id}`, entry: newEntry })
  }

  return newEntry
}

export async function updateBudgetExpense(userId, id, patch) {
  if (!userId || !id) return { error: { message: 'Missing id' } }
  const allowed = ['date', 'amount', 'category', 'custom_category', 'description', 'exclude_daily', 'tx_type', 'merchant', 'payment_mode', 'account_id', 'tags']
  const clean = {}
  for (const k of allowed) {
    if (k in patch) clean[k] = patch[k]
  }
  if ('amount' in clean) clean.amount = Number(parseFloat(clean.amount).toFixed(2))
  const { data, error } = await createClient()
    .from('budget_logs')
    .update(clean)
    .eq('id', id)
    .eq('user_id', userId)
    .select()
    .single()
  if (!error && data) {
    const local = getLocalBudgetLogs(userId).map((l) => (l.id === id ? data : l))
    saveLocalBudgetLogs(userId, local)
  }
  return { data, error }
}

export async function bulkInsertBudgetExpenses(userId, rows) {
  if (!userId || !rows?.length) return { inserted: 0, skipped: 0 }
  const sb = createClient()
  const payload = rows.map((r) => ({
    user_id: userId,
    date: r.date || getLocalDateStr(),
    amount: Number(parseFloat(r.amount).toFixed(2)),
    category: r.category || (r.tx_type === 'income' ? 'income' : 'other'),
    custom_category: r.custom_category || null,
    description: r.description || r.merchant || '',
    exclude_daily: r.tx_type === 'income' || r.category === 'subscriptions',
    tx_type: ['expense', 'income', 'transfer'].includes(r.tx_type) ? r.tx_type : 'expense',
    merchant: r.merchant || null,
    payment_mode: r.payment_mode || null,
    account_id: r.account_id || null,
    source: r.source || 'statement_import',
    tags: Array.isArray(r.tags) ? r.tags : [],
    external_ref: r.external_ref || null,
  }))

  let inserted = 0
  let skipped = 0
  for (const row of payload) {
    const { error } = await sb.from('budget_logs').insert(row)
    if (!error) inserted++
    else if (error.code === '23505') skipped++
    else skipped++
  }
  return { inserted, skipped }
}

async function replayBudgetEntry({ entry }) {
  const supabase = createClient()
  const { error } = await supabase.from('budget_logs').upsert(entry, { onConflict: 'id' })
  if (error) {
    const fallback = { ...entry, description: `${entry.description || ''} ${entry.exclude_daily ? '[EXCLUDE_DAILY]' : '[INCLUDE_DAILY]'}`.trim() }
    delete fallback.exclude_daily
    delete fallback.tx_type
    delete fallback.merchant
    delete fallback.payment_mode
    delete fallback.account_id
    delete fallback.source
    delete fallback.tags
    delete fallback.external_ref
    const { error: err2 } = await supabase.from('budget_logs').upsert(fallback, { onConflict: 'id' })
    if (err2) throw err2
  }
}
if (typeof window !== 'undefined') registerOfflineHandler('budget', replayBudgetEntry)

export async function deleteBudgetExpense(userId, id) {
  const { error } = await createClient().from('budget_logs').delete().eq('id', id).eq('user_id', userId)
  if (error) return { error }
  dequeue(`budget_${id}`)
  saveLocalBudgetLogs(userId, getLocalBudgetLogs(userId).filter((l) => l.id !== id))
  return {}
}

/** Download an array of objects as a clean RFC-4180 CSV file. */
export function exportRowsToCsv(filename, rows, columns) {
  const esc = (v) => {
    const s = v == null ? '' : (Array.isArray(v) ? v.join('|') : String(v))
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const header = columns.map((c) => esc(c.label)).join(',')
  const body = rows.map((r) => columns.map((c) => esc(typeof c.get === 'function' ? c.get(r) : r[c.key])).join(',')).join('\n')
  const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  Object.assign(document.createElement('a'), { href: url, download: filename }).click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
