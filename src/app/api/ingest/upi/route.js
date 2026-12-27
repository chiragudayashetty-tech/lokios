import { NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { inferCategory, inferPaymentMode, parseIndianSms, parseQuickText } from '@/lib/utils/nlpParser'

function coerceAmount(v) {
  if (v === undefined || v === null || v === '') return undefined
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined
  const cleaned = String(v).replace(/[₹,\s]/g, '').replace(/^(rs\.?|inr)/i, '')
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : v
}

function coerceLedger(v) {
  if (v === undefined || v === null || v === '') return undefined
  const s = String(v).trim().toLowerCase()
  if (s.startsWith('biz') || s.startsWith('bus') || s === 'b') return 'business'
  if (s.startsWith('per') || s === 'p') return 'personal'
  return s
}

function coerceTxType(v) {
  if (v === undefined || v === null || v === '') return undefined
  const s = String(v).trim().toLowerCase()
  if (['income', 'received', 'in', 'credit', 'earned'].includes(s)) return 'income'
  if (['transfer', 'self'].includes(s)) return 'transfer'
  if (['expense', 'spent', 'out', 'debit', 'paid'].includes(s)) return 'expense'
  return s
}

const PayloadSchema = z.object({
  sms: z.string().min(3).max(2000).optional(),
  text: z.string().min(1).max(2000).optional(),
  message: z.string().min(3).max(2000).optional(),
  ledger: z.preprocess(coerceLedger, z.enum(['personal', 'business']).optional()),
  amount: z.preprocess(coerceAmount, z.number().positive().optional()),
  merchant: z.string().max(120).optional(),
  category: z.string().max(60).optional(),
  tx_type: z.preprocess(coerceTxType, z.enum(['expense', 'income', 'transfer']).optional()),
  payment_mode: z.string().max(30).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  external_ref: z.string().max(120).optional(),
})

function hashToken(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex')
}

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export async function POST(request) {
  const authHeader = request.headers.get('authorization') || ''
  const rawToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : (request.headers.get('x-lokios-token') || '').trim()

  if (!rawToken || rawToken.length < 16) {
    return NextResponse.json({ error: 'Missing or invalid webhook token' }, { status: 401 })
  }

  const sb = getServiceClient()
  if (!sb) {
    return NextResponse.json({ error: 'Server missing SUPABASE_SERVICE_ROLE_KEY' }, { status: 503 })
  }

  const { data: tokenRow, error: tokErr } = await sb
    .from('ingest_tokens')
    .select('id, user_id, active')
    .eq('token_hash', hashToken(rawToken))
    .eq('active', true)
    .maybeSingle()

  if (tokErr || !tokenRow) {
    return NextResponse.json({ error: 'Invalid or revoked token' }, { status: 401 })
  }

  let body
  try {
    body = PayloadSchema.parse(await request.json())
  } catch (e) {
    return NextResponse.json({ error: 'Invalid payload', details: e?.errors || e?.message }, { status: 400 })
  }

  const rawText = body.sms || body.message || body.text || ''
  const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  let parsed = null
  if (body.amount) {
    const label = String(body.merchant || rawText || 'UPI Payment').trim()
    const inferredMode = body.payment_mode
      ? (inferPaymentMode(body.payment_mode) || body.payment_mode.trim().toLowerCase())
      : (inferPaymentMode(`${label} ${rawText}`) || 'upi')
    const inferredCat = body.category?.trim()
      || (body.tx_type === 'income' ? 'income' : inferCategory(label))
    parsed = {
      ignored: false,
      tx_type: body.tx_type || 'expense',
      amount: body.amount,
      merchant: label,
      description: label,
      category: inferredCat || 'other',
      date: body.date || todayIst,
      payment_mode: inferredMode,
      external_ref: body.external_ref || `hook:${Date.now()}:${crypto.randomBytes(2).toString('hex')}`,
      source: 'sms_webhook',
    }
  } else if (rawText) {
    parsed = body.sms || body.message ? parseIndianSms(rawText) : parseQuickText(rawText)
  }

  if (!parsed || parsed.ignored) {
    return NextResponse.json({ ok: true, skipped: true, reason: parsed?.reason || 'No transaction detected' })
  }
  if (!(parsed.amount > 0)) {
    return NextResponse.json({ ok: false, error: 'Could not detect a valid amount' }, { status: 422 })
  }

  const targetLedger = body.ledger || parsed.ledger || 'personal'

  await sb.from('ingest_tokens').update({ last_used_at: new Date().toISOString() }).eq('id', tokenRow.id)

  if (targetLedger === 'business') {
    const BIZ_ALLOWED = new Set(['software', 'marketing', 'hosting', 'equipment', 'contractors', 'travel', 'office', 'legal', 'other'])
    const bizCat = BIZ_ALLOWED.has(parsed.category) ? parsed.category : (parsed.category === 'subscriptions' ? 'software' : 'other')
    const { data, error } = await sb.from('business_expenses').insert({
      user_id: tokenRow.user_id,
      date: parsed.date || todayIst,
      amount: Number(parsed.amount.toFixed(2)),
      category: bizCat,
      vendor: parsed.merchant,
      description: parsed.description,
      payment_mode: ['upi', 'card', 'cash', 'bank'].includes(parsed.payment_mode) ? parsed.payment_mode : 'upi',
      external_ref: parsed.external_ref,
    }).select().single()
    if (error?.code === '23505') return NextResponse.json({ ok: true, duplicate: true, parsed })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, ledger: 'business', entry: data })
  }

  const { data, error } = await sb.from('budget_logs').insert({
    user_id: tokenRow.user_id,
    date: parsed.date || todayIst,
    amount: Number(parsed.amount.toFixed(2)),
    category: parsed.category || 'other',
    merchant: parsed.merchant,
    description: parsed.description,
    tx_type: parsed.tx_type || 'expense',
    payment_mode: parsed.payment_mode || 'upi',
    exclude_daily: parsed.tx_type === 'income' || parsed.category === 'subscriptions',
    source: 'sms_webhook',
    external_ref: parsed.external_ref,
  }).select().single()

  if (error?.code === '23505') return NextResponse.json({ ok: true, duplicate: true, parsed })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, ledger: 'personal', entry: data })
}
