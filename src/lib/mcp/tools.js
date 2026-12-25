// Loki OS tools for Claude: goals, notes and money.
import { z } from 'zod'
import { getLocalDateStr } from '@/lib/utils/dates'
import { addBusinessExpense, BIZ_CATEGORIES, PAYMENT_MODES } from '@/lib/utils/businessExpenses'
import { addBudgetExpense, BUDGET_CATEGORIES, getCategoryById } from '@/lib/utils/budget'

const read = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
const dateArg = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD')
const out = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 2) }], structuredContent: data })
const must = ({ data, error }, what) => { if (error) throw new Error(`${what}: ${error.message}`); return data }

export function registerTools(server, asOwner) {
  const tool = (name, title, description, inputSchema, fn, annotations = read) =>
    server.registerTool(name, { title, description, inputSchema, annotations }, (args) => asOwner((sb, uid) => fn(args, sb, uid)).then(out))
  const activeGoals = async (sb, uid) => must(await sb.from('goals').select('id, title, deadline, progress').eq('user_id', uid).eq('status', 'active'), 'goals')

  tool('get_today', 'Today in Loki OS', 'Active goals and the day\'s spending.', { date: dateArg.optional() }, async ({ date }, sb, uid) => {
    const day = date || getLocalDateStr()
    const spend = must(await sb.from('budget_logs').select('amount, category, description').eq('user_id', uid).eq('date', day), 'budget_logs')
    return { date: day, goals: await activeGoals(sb, uid), spend }
  })

  tool('get_history', 'Loki OS history', 'Latest rows of one area: goals, notes, budget_logs, business_expenses.', {
    area: z.enum(['goals', 'notes', 'budget_logs', 'business_expenses']), limit: z.number().int().min(1).max(200).default(50),
  }, async ({ area, limit }, sb, uid) => {
    const notes = area === 'notes'
    let q = sb.from(notes ? 'workspace_documents' : area).select(notes ? 'id, title, text:content->>text, updated_at' : '*').eq('user_id', uid)
    if (notes) q = q.is('archived_at', null)
    const rows = must(await q.order(notes ? 'updated_at' : 'created_at', { ascending: false }).limit(limit), area)
    return { area, count: rows.length, rows }
  })

  tool('add_note', 'Add note', 'Save a text note.', { title: z.string().max(200).default(''), text: z.string().min(1).max(20000) }, async (a, sb, uid) => {
    const row = must(await sb.from('workspace_documents').insert({ user_id: uid, title: a.title, content: { text: a.text } }).select('id').single(), 'add note')
    return { saved: true, id: row.id }
  }, write)

  tool('log_expense', 'Log expense', `Log personal spending (₹). Categories: ${BUDGET_CATEGORIES.map((c) => c.id).join(', ')}.`, {
    amount: z.number().positive().max(10000000), category: z.string().default('other'), description: z.string().max(500).optional(),
    date: dateArg.optional(), include_in_daily: z.boolean().optional(),
  }, async (a, sb, uid) => {
    const category = getCategoryById(a.category)?.id === a.category ? a.category : 'other'
    const entry = await addBudgetExpense(uid, {
      date: a.date || getLocalDateStr(), amount: a.amount, category,
      custom_category: category === 'other' && a.category !== 'other' ? a.category : null,
      description: a.description || '', ...(typeof a.include_in_daily === 'boolean' ? { exclude_daily: !a.include_in_daily } : {}),
    })
    return { logged: true, entry: { date: entry.date, amount: entry.amount, category: entry.category } }
  }, write)

  tool('log_business_expense', 'Log business expense', `Log a business expense (₹). Categories: ${BIZ_CATEGORIES.map((c) => c.id).join(', ')}.`, {
    amount: z.number().positive().max(100000000), category: z.enum(BIZ_CATEGORIES.map((c) => c.id)).default('other'),
    description: z.string().max(500).optional(), vendor: z.string().max(200).optional(), date: dateArg.optional(),
    payment_mode: z.enum(PAYMENT_MODES).optional(), receipt_url: z.string().url().optional(),
  }, async (a, sb, uid) => {
    const res = await addBusinessExpense(uid, a)
    if (res.error) throw new Error(`business expense: ${res.error.message}`)
    return { logged: true, entry: { date: res.data.date, amount: res.data.amount, category: res.data.category } }
  }, write)
}
