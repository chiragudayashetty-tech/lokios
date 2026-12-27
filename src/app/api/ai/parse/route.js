import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { parseNaturalUtterance } from '@/lib/utils/nlpParser'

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
      const today = new Date().toISOString().slice(0, 10)
      const prompt = [
        `You extract clean finance transactions from casual voice speech (including English, Hinglish, filler words like "maybe", "uh", "I had", "rupees", "paid through"), bank SMS alerts, or payment screenshots.`,
        `DROP ALL FILLERS. "merchant" / "description" must be ONLY the short item or shop name (e.g. "Coffee", "Blue Tokai", "Swiggy Lunch", "Auto", "Fuel"), NEVER the full spoken sentence.`,
        `Return strict JSON ONLY with key "items": an array of objects, each having:`,
        `- tx_type: "expense" | "income"`,
        `- amount: number (positive)`,
        `- merchant: string (short 1-3 words, Title Case)`,
        `- description: string (same short clean name)`,
        `- category: one of ${ALLOWED_CATS.map((c) => `"${c}"`).join(' | ')}`,
        `- date: "YYYY-MM-DD" (today is ${today})`,
        `- payment_mode: "gpay" | "phonepe" | "paytm" | "upi" | "card" | "cash" | "bank"`,
        `- ledger: "personal" | "business"`,
        `If the user mentions multiple expenses in one sentence (e.g. "coffee 250 and auto 120"), return multiple objects in "items".`,
      ].join('\n')

      const parts = [{ text: text ? `${prompt}\n\nInput: ${text}` : prompt }]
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
          const items = Array.isArray(parsed?.items) ? parsed.items : (parsed?.amount ? [parsed] : [])
          if (items.length > 0) {
            return NextResponse.json({ mode: 'ai', items, result: items[0] })
          }
        }
      }
    } catch {
      // Fall through cleanly to local parser
    }
  }

  if (text) {
    const items = parseNaturalUtterance(text)
    return NextResponse.json({ mode: 'local', items, result: items[0] || null })
  }

  return NextResponse.json({
    mode: 'local',
    needsKeyForImage: !!imageBase64,
    message: imageBase64
      ? 'Screenshot received! Add GEMINI_API_KEY in Vercel env vars for automatic AI OCR, or speak/type the payment below.'
      : 'Nothing to parse.',
  })
}
