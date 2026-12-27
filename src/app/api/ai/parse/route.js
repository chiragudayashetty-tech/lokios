import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { parseQuickText, parseIndianSms } from '@/lib/utils/nlpParser'

const ALLOWED_CATS = ['food', 'groceries', 'transport', 'subscriptions', 'shopping', 'entertainment', 'health', 'learning', 'income', 'salary', 'other']

export async function POST(request) {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const text = String(body.text || '').trim()
  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : ''
  const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'image/png'

  const apiKey = process.env.GEMINI_API_KEY
  if (apiKey && (imageBase64 || text)) {
    try {
      const prompt = `Extract transaction details as strict JSON only with keys: tx_type ("expense"|"income"), amount (number), merchant (string), category (${ALLOWED_CATS.map((c) => `"${c}"`).join('|')}), date (YYYY-MM-DD, today is ${new Date().toISOString().slice(0, 10)}), payment_mode ("gpay"|"phonepe"|"paytm"|"upi"|"card"|"cash"|"bank"), description (string). If multiple transactions appear in a statement/image, return {"items":[...]}.`
      const parts = [{ text: text ? `${prompt}\n\nText: ${text}` : prompt }]
      if (imageBase64) {
        const cleaned = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64
        parts.push({ inline_data: { mime_type: mimeType, data: cleaned } })
      }
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
        }),
      })
      if (res.ok) {
        const json = await res.json()
        const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text
        if (raw) {
          const parsed = JSON.parse(raw)
          return NextResponse.json({ mode: 'ai', result: parsed })
        }
      }
    } catch {
      // Fall through cleanly to local parser
    }
  }

  if (text) {
    const looksLikeSms = /\b(debited|credited|a\/c|upi\/|avl bal|utr|ref no)\b/i.test(text)
    const p = looksLikeSms ? parseIndianSms(text) : parseQuickText(text)
    return NextResponse.json({ mode: 'local', result: p })
  }

  return NextResponse.json({
    mode: 'local',
    needsKeyForImage: !!imageBase64,
    message: imageBase64
      ? 'Screenshot received! Add GEMINI_API_KEY in Vercel env vars for automatic AI OCR, or type the quick summary below to parse instantly.'
      : 'Nothing to parse.',
  })
}
