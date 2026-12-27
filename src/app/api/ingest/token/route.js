import { NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { createClient } from '@/lib/supabase/server'

function hashToken(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex')
}

export async function GET() {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data, error } = await sb
    .from('ingest_tokens')
    .select('id, label, token_prefix, active, last_used_at, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ tokens: data || [] })
}

export async function POST(request) {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const label = String(body.label || 'Phone SMS Forwarder').trim().slice(0, 60)
  const raw = `loki_${crypto.randomBytes(24).toString('hex')}`
  const token_hash = hashToken(raw)
  const token_prefix = `${raw.slice(0, 12)}…`

  const { data, error } = await sb
    .from('ingest_tokens')
    .insert({ user_id: user.id, label, token_hash, token_prefix, active: true })
    .select('id, label, token_prefix, active, last_used_at, created_at')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ token: data, secret: raw })
}

export async function DELETE(request) {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing token id' }, { status: 400 })

  const { error } = await sb.from('ingest_tokens').delete().eq('id', id).eq('user_id', user.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
