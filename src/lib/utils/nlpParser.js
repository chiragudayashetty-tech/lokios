// Natural-language expense parser + Indian Bank/UPI SMS parser
// Handles both quick texts like "Dinner at Toit 1450 yesterday via gpay"
// and real bank/UPI SMS alerts like "Rs.450.00 debited from A/C XX1234 to SWIGGY UPI/DR/123456"

import { getLocalDateStr } from '@/lib/utils/dates'

const CATEGORY_KEYWORDS = [
  { id: 'food', words: ['dinner', 'lunch', 'breakfast', 'brunch', 'coffee', 'cafe', 'tea', 'chai', 'swiggy', 'zomato', 'kfc', 'mcdonald', 'pizza', 'burger', 'biryani', 'shawarma', 'restaurant', 'bar', 'pub', 'toit', 'starbucks', 'tokai', 'snack', 'food', 'eat', 'meal', 'bakery', 'juice', 'dessert', 'ice cream', 'coke'] },
  { id: 'groceries', words: ['blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart', 'grocery', 'groceries', 'supermarket', 'milk', 'vegetable', 'veggie', 'fruit', 'bread', 'rice', 'egg', 'provision', 'mart'] },
  { id: 'transport', words: ['uber', 'ola', 'rapido', 'cab', 'auto', 'rickshaw', 'metro', 'bus', 'train', 'irctc', 'abhibus', 'redbus', 'flight', 'fuel', 'petrol', 'diesel', 'hpcl', 'bpcl', 'iocl', 'shell', 'parking', 'toll', 'fastag', 'commute', 'travel'] },
  { id: 'subscriptions', words: ['netflix', 'spotify', 'youtube', 'prime', 'hotstar', 'jio', 'airtel', 'vi', 'wifi', 'broadband', 'act', 'electric', 'bescom', 'electricity', 'water', 'gas', 'rent', 'recharge', 'bill', 'emi', 'insurance', 'sip', 'icloud', 'google one', 'claude', 'chatgpt', 'openai', 'adobe', 'vercel', 'subscription', 'apple media', 'sub'] },
  { id: 'shopping', words: ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'zara', 'h&m', 'uniqlo', 'croma', 'reliance', 'shoe', 'sandal', 'shirt', 'jeans', 'cloth', 'clothes', 'gift', 'watch', 'phone', 'laptop', 'gadget', 'shopping', 'order', 'boxer', 'shawl'] },
  { id: 'entertainment', words: ['movie', 'cinema', 'pvr', 'inox', 'bookmyshow', 'game', 'gta', 'ps5', 'steam', 'concert', 'event', 'trip', 'turf', 'bowling', 'club', 'party', 'popcorn', 'outing', 'ticket'] },
  { id: 'health', words: ['medicine', 'pharmacy', 'apollo', '1mg', 'pharmeasy', 'doctor', 'clinic', 'hospital', 'lab', 'gym', 'cult', 'protein', 'supplement', 'dentist', 'health', 'checkup', 'tablet'] },
  { id: 'learning', words: ['course', 'udemy', 'coursera', 'book', 'kindle', 'tuition', 'class', 'workshop', 'seminar', 'exam', 'fee', 'school', 'college', 'learning'] },
]

const PAYMENT_KEYWORDS = [
  { mode: 'gpay', words: ['gpay', 'google pay', 'googlepay', 'okaxis', 'okhdfcbank', 'okicici', 'oksbi'] },
  { mode: 'phonepe', words: ['phonepe', 'phone pe', 'ybl', 'ibl', 'axl'] },
  { mode: 'paytm', words: ['paytm'] },
  { mode: 'card', words: ['credit card', 'debit card', 'card', 'visa', 'mastercard', 'rupay', 'amex', 'cc'] },
  { mode: 'cash', words: ['cash', 'notes'] },
  { mode: 'upi', words: ['upi', 'vpa', 'bhim', 'cred'] },
  { mode: 'bank', words: ['neft', 'imps', 'rtgs', 'netbanking', 'bank transfer', 'a/c', 'acct', 'account'] },
]

const INCOME_WORDS = ['received', 'credited', 'salary', 'refund', 'cashback', 'income', 'got paid', 'bonus', 'dividend', 'interest credited', 'deposited', 'won', 'reimbursed', 'settlement received']

export function inferCategory(text, customCategories = []) {
  const lower = String(text || '').toLowerCase()
  for (const cc of customCategories) {
    if (cc.label && lower.includes(cc.label.toLowerCase())) return cc.slug
  }
  for (const group of CATEGORY_KEYWORDS) {
    for (const word of group.words) {
      if (lower.includes(word)) return group.id
    }
  }
  return 'other'
}

export function inferPaymentMode(text) {
  const lower = String(text || '').toLowerCase()
  for (const p of PAYMENT_KEYWORDS) {
    for (const word of p.words) {
      if (lower.includes(word)) return p.mode
    }
  }
  return ''
}

function parseDateToken(text, baseDate = new Date()) {
  const lower = String(text || '').toLowerCase()
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 12)
  if (/\byesterday\b|\byday\b/.test(lower)) {
    d.setDate(d.getDate() - 1)
    return { date: getLocalDateStr(d), label: 'Yesterday', matched: true }
  }
  if (/\bday before\b/.test(lower)) {
    d.setDate(d.getDate() - 2)
    return { date: getLocalDateStr(d), label: getLocalDateStr(d), matched: true }
  }
  if (/\btoday\b|\btdy\b/.test(lower)) {
    return { date: getLocalDateStr(d), label: 'Today', matched: true }
  }
  // ISO YYYY-MM-DD
  const iso = lower.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/)
  if (iso) {
    const dt = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12)
    return { date: getLocalDateStr(dt), label: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), matched: true }
  }
  // DD/MM/YYYY or DD-MM-YY or DD/MM
  const dmy = lower.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/)
  if (dmy) {
    const day = Number(dmy[1])
    const mon = Number(dmy[2])
    let yr = dmy[3] ? Number(dmy[3]) : baseDate.getFullYear()
    if (yr < 100) yr += 2000
    if (mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
      const dt = new Date(yr, mon - 1, day, 12)
      return { date: getLocalDateStr(dt), label: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), matched: true }
    }
  }
  // "12 dec", "dec 12"
  const months = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }
  const dm = lower.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/)
  if (dm) {
    const dt = new Date(baseDate.getFullYear(), months[dm[2]], Number(dm[1]), 12)
    return { date: getLocalDateStr(dt), label: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), matched: true }
  }
  const md = lower.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b/)
  if (md) {
    const dt = new Date(baseDate.getFullYear(), months[md[1]], Number(md[2]), 12)
    return { date: getLocalDateStr(dt), label: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), matched: true }
  }
  return { date: getLocalDateStr(d), label: 'Today', matched: false }
}

function extractAmount(text) {
  const s = String(text || '')
  // Prefer explicit currency-prefixed amounts (INR, Rs., ₹)
  const cur = s.match(/(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i)
  if (cur) return parseFloat(cur[1].replace(/,/g, ''))
  // Amount with k suffix (e.g. 1.5k, 2k)
  const kMatch = s.match(/\b(\d+(?:\.\d+)?)\s*k\b/i)
  if (kMatch) return parseFloat(kMatch[1]) * 1000
  // Remove dates before picking bare number
  const stripped = s
    .replace(/\b20\d{2}-\d{1,2}-\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?\b/g, ' ')
    .replace(/\b(?:xx|x|\*){2,}\d{3,6}\b/gi, ' ')
    .replace(/\bref(?:erence)?[:\s#]*\d{6,}\b/gi, ' ')
    .replace(/\b\d{8,}\b/g, ' ')
    .replace(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/gi, ' ')
    .replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b/gi, ' ')
  const nums = stripped.match(/\b\d[\d,]*(?:\.\d{1,2})?\b/g)
  if (!nums || !nums.length) return 0
  // Pick first reasonable monetary number (>0)
  for (const raw of nums) {
    const val = parseFloat(raw.replace(/,/g, ''))
    if (val > 0 && val < 100000000) return val
  }
  return 0
}

function cleanMerchant(text, amount) {
  let s = String(text || '')
    .replace(/(?:₹|rs\.?|inr)\s*[0-9][0-9,]*(?:\.\d{1,2})?/gi, ' ')
    .replace(/\b\d+(?:\.\d+)?\s*k\b/gi, ' ')
    .replace(/\b(yesterday|today|yday|tdy|day before)\b/gi, ' ')
    .replace(/\b20\d{2}-\d{1,2}-\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?\b/g, ' ')
    .replace(/\b(via|using|through|with|paid|spent|bought|received|got|credited|debited|from|on|by|for|rs|inr|upi|gpay|google pay|phonepe|paytm|card|cash|bank|neft|imps|rtgs)\b/gi, ' ')
  if (amount > 0) {
    s = s.replace(new RegExp(`\\b${Math.round(amount)}\\b`, 'g'), ' ')
  }
  s = s.replace(/\s+/g, ' ').replace(/^[\s\-–—,.:]+|[\s\-–—,.:]+$/g, '')
  if (!s) return ''
  // Prefer text after "at" / "to"
  const atMatch = String(text || '').match(/\b(?:at|to)\s+([A-Za-z0-9 '&._-]{2,32})/i)
  if (atMatch) {
    const cleaned = atMatch[1].replace(/\s+\d.*$/, '').trim()
    if (cleaned.length >= 2) return titleCase(cleaned)
  }
  return titleCase(s.slice(0, 40))
}

function titleCase(str) {
  return str.split(' ').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
}

/** Parse a natural-language expense text into structured fields. */
export function parseQuickText(input, customCategories = []) {
  const text = String(input || '').trim()
  if (!text) return null
  const lower = text.toLowerCase()
  const amount = extractAmount(text)
  const { date, label: dateLabel } = parseDateToken(text)
  const isIncome = INCOME_WORDS.some((w) => lower.includes(w))
  const tx_type = isIncome ? 'income' : 'expense'
  const category = isIncome ? (lower.includes('salary') ? 'salary' : 'income') : inferCategory(text, customCategories)
  const payment_mode = inferPaymentMode(text) || 'upi'
  const merchant = cleanMerchant(text, amount) || (isIncome ? 'Income' : 'Expense')

  return {
    tx_type,
    amount,
    merchant,
    description: merchant !== text ? text.replace(/\s+/g, ' ').trim() : merchant,
    category,
    date,
    dateLabel,
    payment_mode,
    source: 'nlp',
    confidence: amount > 0 ? 0.85 : 0.3,
  }
}

/** Parse Indian bank / UPI SMS alerts into structured transactions. */
export function parseIndianSms(smsText, customCategories = []) {
  const raw = String(smsText || '').trim()
  if (!raw) return null
  const lower = raw.toLowerCase()

  // Ignore OTP / promotional SMS
  if (/\botp\b|\bverification code\b|\bdo not share\b/i.test(raw) && !/debited|credited/i.test(raw)) {
    return { ignored: true, reason: 'OTP / verification message' }
  }

  const amount = extractAmount(raw)
  if (!(amount > 0)) return { ignored: true, reason: 'No transaction amount found' }

  const isCredit = /\b(credited|received|deposited|refund|cashback)\b/i.test(raw) && !/\bdebited\b/i.test(raw)
  const tx_type = isCredit ? 'income' : 'expense'
  const { date } = parseDateToken(raw)
  const payment_mode = inferPaymentMode(raw) || 'upi'

  // Extract UTR / Ref number for deduplication
  const refMatch = raw.match(/(?:UPI\/(?:DR|CR)\/|Ref(?:erence)?\s*(?:No\.?|#|:)?\s*|UTR\s*(?:No\.?|#|:)?\s*)([A-Za-z0-9]{6,22})/i)
  const external_ref = refMatch ? `sms:${refMatch[1].toUpperCase()}` : `sms:${date}:${amount}:${raw.slice(0, 40).replace(/\W+/g, '').toLowerCase()}`

  // Extract merchant / counterparty
  let merchant = ''
  const patterns = [
    /UPI\/(?:DR|CR)\/[0-9A-Za-z]+\/([A-Za-z0-9 ._-]{2,32})/i,
    /\b(?:to|at|towards|paid to|from)\s+([A-Za-z0-9& ._-]{2,32}?)(?:\s+(?:on|via|ref|upi|avl|bal|using|\.|,|$))/i,
    /\binfo[:\s]+(?:upi[\/\-])?([A-Za-z0-9 ._-]{2,32})/i,
  ]
  for (const rx of patterns) {
    const m = raw.match(rx)
    if (m && m[1]?.trim()) {
      merchant = titleCase(m[1].trim().replace(/\s+/g, ' '))
      break
    }
  }
  if (!merchant) merchant = isCredit ? 'Bank Credit' : 'UPI Payment'

  const category = isCredit ? (lower.includes('salary') ? 'salary' : 'income') : inferCategory(`${merchant} ${raw}`, customCategories)

  return {
    ignored: false,
    tx_type,
    amount,
    merchant,
    description: `${merchant} (${raw.slice(0, 90).trim()})`,
    category,
    date,
    payment_mode,
    external_ref,
    source: 'sms_webhook',
  }
}
