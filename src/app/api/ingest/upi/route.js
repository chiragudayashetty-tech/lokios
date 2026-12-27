import { NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { parseIndianSms, parseQuickText } from '@/lib/utils/nlpParser'

const PayloadSchema = z.object({
  sms: z.string().min(3).max(2000).optional(),
  text: z.string().min(3).max(2000).optional(),
  message: z.string().min(3).max(2000).optional(),
  ledger: z.enum(['personal', 'business']).optional().default('personal'),
  amount: z.number().positive().optional(),
  merchant: z.string().max(120).optional(),
  category: z.string().max(60).optional(),
  tx_type: z.enum(['expense', 'income', 'transfer']).optional(),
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
  let parsed = null
  if (body.amount) {
    parsed = {
      ignored: false,
      tx_type: body.tx_type || 'expense',
      amount: body.amount,
      merchant: body.merchant || 'UPI Payment',
      description: body.merchant || rawText || 'UPI Payment',
      category: body.category || (body.tx_type === 'income' ? 'income' : 'other'),
      date: body.date || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
      payment_mode: body.payment_mode || 'upi',
      external_ref: body.external_ref || `hook:${Date.now()}:${body.amount}`,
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

  await sb.from('ingest_tokens').update({ last_used_at: new Date().toISOString() }).eq('id', tokenRow.id)

  if (body.ledger === 'business') {
    const { data, error } = await sb.from('business_expenses').insert({
      user_id: tokenRow.user_id,
      date: parsed.date,
      amount: Number(parsed.amount.toFixed(2)),
      category: parsed.category === 'other' ? 'other' : 'software',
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
    date: parsed.date,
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
