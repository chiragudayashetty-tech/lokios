// Loki OS tools for Claude: tasks, goals, notes and money.
import { z } from 'zod'
import { getLocalDateStr } from '@/lib/utils/dates'
import { addBusinessExpense, BIZ_CATEGORIES, PAYMENT_MODES } from '@/lib/utils/businessExpenses'
import { addBudgetExpense, BUDGET_CATEGORIES, getCategoryById } from '@/lib/utils/budget'

const read = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
const dateArg = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD')
const out = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 2) }], structuredContent: data })
const must = ({ data, error }, what) => { if (error) throw new Error(`${what}: ${error.message}`); return data }

/** Find one row by id or by (part of) its title. */
function pick(rows, ref, kind) {
  const q = ref.trim().toLowerCase()
  const exact = rows.filter((r) => r.id === ref || r.title.toLowerCase() === q)
  const hits = exact.length ? exact : rows.filter((r) => r.title.toLowerCase().includes(q))
  if (hits.length === 1) return hits[0]
  throw new Error(`${hits.length ? 'Several' : 'No'} ${kind}s match "${ref}". Options: ${(hits.length ? hits : rows).slice(0, 15).map((r) => `${r.title} (${r.id})`).join('; ')}`)
}

export function registerTools(server, asOwner) {
  const tool = (name, title, description, inputSchema, fn, annotations = read) =>
    server.registerTool(name, { title, description, inputSchema, annotations }, (args) => asOwner((sb, uid) => fn(args, sb, uid)).then(out))
  const openTasks = async (sb, uid) => must(await sb.from('tasks').select('id, title, due_date, goal_id').eq('user_id', uid).eq('status', 'pending'), 'tasks')
  const activeGoals = async (sb, uid) => must(await sb.from('goals').select('id, title, deadline').eq('user_id', uid).eq('status', 'active'), 'goals')

  tool('get_today', 'Today in Loki OS', 'Open tasks, active goals and the day\'s spending. Call this first to get names and ids.', { date: dateArg.optional() }, async ({ date }, sb, uid) => {
    const day = date || getLocalDateStr()
    const spend = must(await sb.from('budget_logs').select('amount, category, description').eq('user_id', uid).eq('date', day), 'budget_logs')
    return { date: day, open_tasks: await openTasks(sb, uid), goals: await activeGoals(sb, uid), spend }
  })

  tool('get_history', 'Loki OS history', 'Latest rows of one area: tasks, goals, notes, budget_logs, business_expenses.', {
    area: z.enum(['tasks', 'goals', 'notes', 'budget_logs', 'business_expenses']), limit: z.number().int().min(1).max(200).default(50),
  }, async ({ area, limit }, sb, uid) => {
    const notes = area === 'notes'
    let q = sb.from(notes ? 'workspace_documents' : area).select(notes ? 'id, title, text:content->>text, updated_at' : '*').eq('user_id', uid)
    if (notes) q = q.is('archived_at', null)
    const rows = must(await q.order(notes ? 'updated_at' : 'created_at', { ascending: false }).limit(limit), area)
    return { area, count: rows.length, rows }
  })

  tool('add_task', 'Add task', 'Create a task, optionally due on a date and linked to a goal (id or name).', {
    title: z.string().min(1).max(200), due_date: dateArg.optional(), goal: z.string().optional(),
  }, async (a, sb, uid) => {
    const goal_id = a.goal ? pick(await activeGoals(sb, uid), a.goal, 'goal').id : null
    return { task: must(await sb.from('tasks').insert({ user_id: uid, title: a.title, due_date: a.due_date || null, goal_id }).select('id, title, due_date').single(), 'add task') }
  }, write)

  tool('complete_task', 'Complete task', 'Mark a task done. Task = id or name.', { task: z.string().min(1) }, async (a, sb, uid) => {
    const task = pick(await openTasks(sb, uid), a.task, 'task')
    must(await sb.from('tasks').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', task.id).eq('user_id', uid), 'complete task')
    return { completed: task.title }
  }, write)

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
