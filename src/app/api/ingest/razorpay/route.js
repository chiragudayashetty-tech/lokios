import { NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

function verifySignature(rawBody, signature, secret) {
  if (!rawBody || !signature || !secret) return false
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(signature, 'utf8')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export async function POST(request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET
  const userId = process.env.LOKIOS_USER_ID
  if (!secret || !userId) {
    return NextResponse.json(
      { error: 'Missing RAZORPAY_WEBHOOK_SECRET or LOKIOS_USER_ID in Vercel env vars' },
      { status: 503 }
    )
  }

  const rawBody = await request.text()
  const sig = request.headers.get('x-razorpay-signature') || ''
  if (!verifySignature(rawBody, sig, secret)) {
    return NextResponse.json({ error: 'Invalid Razorpay signature' }, { status: 401 })
  }

  let event
  try {
    event = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const eventName = event?.event || ''
  if (eventName !== 'payment.captured' && eventName !== 'order.paid') {
    return NextResponse.json({ ok: true, ignored: true, event: eventName })
  }

  const payment = event?.payload?.payment?.entity
  if (!payment?.id || !payment?.amount) {
    return NextResponse.json({ ok: true, ignored: true, reason: 'No payment entity' })
  }

  const sb = getServiceClient()
  if (!sb) {
    return NextResponse.json({ error: 'Missing SUPABASE_SERVICE_ROLE_KEY' }, { status: 503 })
  }

  const amountInr = Number((Number(payment.amount) / 100).toFixed(2))
  const methodMap = { upi: 'upi', card: 'card', netbanking: 'bank', wallet: 'upi' }
  const payment_mode = methodMap[String(payment.method || '').toLowerCase()] || 'upi'
  const notes = payment.notes && typeof payment.notes === 'object' ? payment.notes : {}
  const noteLabel = notes.course || notes.product || notes.name || payment.description || 'Enrollment'
  const payer = payment.email || payment.contact || ''
  const date = payment.created_at
    ? new Date(Number(payment.created_at) * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
    : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

  const { data, error } = await sb.from('budget_logs').insert({
    user_id: userId,
    date,
    amount: amountInr,
    category: 'income',
    custom_category: 'Razorpay',
    merchant: `Razorpay · ${String(noteLabel).slice(0, 40)}`,
    description: `${noteLabel}${payer ? ` (${payer})` : ''}`,
    tx_type: 'income',
    payment_mode,
    exclude_daily: true,
    source: 'razorpay_webhook',
    tags: ['razorpay', 'business', 'enrollment'],
    external_ref: `rzp:${payment.id}`,
  }).select().single()

  if (error?.code === '23505') {
    return NextResponse.json({ ok: true, duplicate: true, payment_id: payment.id })
  }
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true, entry: data })
}
