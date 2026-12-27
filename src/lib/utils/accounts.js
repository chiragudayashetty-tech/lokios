// Accounts, Credit Cards, Custom Categories, Category Budgets, and Split Bills helpers.
import { createClient } from '@/lib/supabase/client'

export const ACCOUNT_TYPES = [
  { id: 'upi', label: 'UPI App', hint: 'GPay, PhonePe, Paytm, BHIM' },
  { id: 'bank', label: 'Bank Account', hint: 'Savings or Current' },
  { id: 'credit_card', label: 'Credit Card', hint: 'Limit, billing & due reminders' },
  { id: 'cash', label: 'Cash', hint: 'Wallet & physical cash' },
  { id: 'wallet', label: 'Wallet', hint: 'Amazon Pay, Sodexo, Fastag' },
  { id: 'investment', label: 'Investment', hint: 'MF, FD, Stocks, PPF' },
]

export const PAYMENT_MODE_LABELS = {
  gpay: 'GPay',
  phonepe: 'PhonePe',
  paytm: 'Paytm',
  upi: 'UPI',
  card: 'Card',
  bank: 'Bank',
  cash: 'Cash',
}

export function formatPaymentMode(mode) {
  if (!mode) return ''
  return PAYMENT_MODE_LABELS[String(mode).toLowerCase()] || String(mode).toUpperCase()
}

export function nextDayOfMonth(day, now = new Date()) {
  if (!day || day < 1 || day > 31) return null
  const y = now.getFullYear(), m = now.getMonth()
  const thisMonthLast = new Date(y, m + 1, 0).getDate()
  let target = new Date(y, m, Math.min(day, thisMonthLast), 12)
  const todayMid = new Date(y, m, now.getDate(), 12)
  if (target < todayMid) {
    const nextMonthLast = new Date(y, m + 2, 0).getDate()
    target = new Date(y, m + 1, Math.min(day, nextMonthLast), 12)
  }
  const daysLeft = Math.round((target - todayMid) / 86400000)
  return { date: target.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), daysLeft }
}

export async function fetchMoneyExtras(userId) {
  if (!userId) return { accounts: [], customCats: [], catBudgets: [], splits: [], participants: [] }
  const sb = createClient()
  const [a, c, b, s, p] = await Promise.all([
    sb.from('accounts').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
    sb.from('custom_categories').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
    sb.from('category_budgets').select('*').eq('user_id', userId),
    sb.from('split_bills').select('*').eq('user_id', userId).order('date', { ascending: false }),
    sb.from('split_participants').select('*').eq('user_id', userId),
  ])
  return {
    accounts: a.data || [],
    customCats: c.data || [],
    catBudgets: b.data || [],
    splits: s.data || [],
    participants: p.data || [],
  }
}

export async function upsertCategoryBudget(userId, category_id, monthly_limit, scope = 'personal') {
  const sb = createClient()
  return sb.from('category_budgets').upsert(
    { user_id: userId, category_id, scope, monthly_limit: Math.max(0, Number(monthly_limit) || 0) },
    { onConflict: 'user_id,category_id,scope' }
  ).select().single()
}

export async function createCustomCategory(userId, { label, color, icon = 'Tag', scope = 'personal', exclude_daily = false }) {
  const slug = String(label || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `cat-${Date.now()}`
  return createClient().from('custom_categories').insert({
    user_id: userId, slug, label: label.trim(), color: color || '#10b981', icon, scope, exclude_daily: !!exclude_daily,
  }).select().single()
}

export const deleteCustomCategory = (userId, id) =>
  createClient().from('custom_categories').delete().eq('id', id).eq('user_id', userId)
