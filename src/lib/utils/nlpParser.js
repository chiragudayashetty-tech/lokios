// Smart Conversational Voice + Natural-Language + Indian Bank/UPI SMS parser
// Drops filler words from casual speech like:
//   "maybe today I had a coffee for 450 rupees, I paid through Google Pay"
//   -> { merchant: "Coffee", amount: 450, category: "food", payment_mode: "gpay", date: today, tx_type: "expense" }
// Also handles multi-item speech ("coffee for 250 and auto 120 via gpay"),
// spoken numbers ("four hundred fifty"), business hints, and bank/UPI SMS alerts.

import { getLocalDateStr } from '@/lib/utils/dates'

const CATEGORY_KEYWORDS = [
  { id: 'food', words: ['dinner', 'lunch', 'breakfast', 'brunch', 'coffee', 'cafe', 'tea', 'chai', 'latte', 'espresso', 'cappuccino', 'swiggy', 'zomato', 'kfc', 'mcdonald', 'dominos', 'pizza', 'burger', 'biryani', 'shawarma', 'dosa', 'idli', 'vada', 'roti', 'thali', 'restaurant', 'bar', 'pub', 'toit', 'starbucks', 'blue tokai', 'tokai', 'snack', 'snacks', 'food', 'eat', 'meal', 'bakery', 'juice', 'dessert', 'ice cream', 'coke', 'pepsi', 'soda', 'drink', 'drinks', 'popcorn', 'momos', 'noodles', 'sandwich', 'pasta', 'cake', 'chocolate', 'maggi'] },
  { id: 'groceries', words: ['blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart', 'grocery', 'groceries', 'supermarket', 'milk', 'vegetable', 'vegetables', 'veggie', 'fruit', 'fruits', 'bread', 'rice', 'egg', 'eggs', 'provision', 'mart', 'atta', 'dal', 'oil', 'butter', 'paneer', 'curd', 'water can'] },
  { id: 'transport', words: ['uber', 'ola', 'rapido', 'namma yatri', 'cab', 'taxi', 'auto', 'rickshaw', 'metro', 'bus', 'train', 'irctc', 'abhibus', 'abhi bus', 'redbus', 'flight', 'fuel', 'petrol', 'diesel', 'hpcl', 'bpcl', 'iocl', 'shell', 'parking', 'toll', 'fastag', 'commute', 'travel', 'ride', 'drop', 'pickup', 'bike repair', 'puncture'] },
  { id: 'subscriptions', words: ['netflix', 'spotify', 'youtube', 'prime', 'hotstar', 'jio', 'airtel', 'vi', 'wifi', 'broadband', 'act', 'electric', 'bescom', 'electricity', 'water bill', 'gas bill', 'cylinder', 'lpg', 'rent', 'recharge', 'bill', 'emi', 'insurance', 'sip', 'icloud', 'google one', 'claude', 'chatgpt', 'openai', 'adobe', 'vercel', 'bunny', 'aisensy', 'subscription', 'apple media', 'sub', 'maintenance'] },
  { id: 'shopping', words: ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'zara', 'h&m', 'uniqlo', 'croma', 'reliance', 'shoe', 'shoes', 'sandal', 'sandals', 'shirt', 'tshirt', 't-shirt', 'jeans', 'pant', 'pants', 'cloth', 'clothes', 'gift', 'gifts', 'watch', 'phone', 'charger', 'cable', 'laptop', 'gadget', 'shopping', 'order', 'boxer', 'boxers', 'shawl', 'bag', 'perfume', 'cosmetic', 'skincare'] },
  { id: 'entertainment', words: ['movie', 'cinema', 'pvr', 'inox', 'bookmyshow', 'game', 'gta', 'ps5', 'steam', 'concert', 'event', 'trip', 'turf', 'bowling', 'club', 'party', 'outing', 'ticket', 'tickets', 'netflix', 'date', 'treking', 'trek', 'resort', 'stay'] },
  { id: 'health', words: ['medicine', 'medicines', 'meds', 'pharmacy', 'apollo', '1mg', 'pharmeasy', 'doctor', 'clinic', 'hospital', 'lab test', 'blood test', 'medical test', 'gym', 'cult', 'protein', 'whey', 'supplement', 'dentist', 'health', 'checkup', 'tablet', 'tablets', 'haircut', 'salon', 'spa', 'grooming', 'barber'] },
  { id: 'learning', words: ['course', 'udemy', 'coursera', 'book', 'books', 'kindle', 'tuition', 'class', 'workshop', 'seminar', 'exam', 'fee', 'fees', 'school', 'college', 'learning', 'print', 'xerox', 'stationery', 'notebook', 'pen'] },
]

const PAYMENT_KEYWORDS = [
  { mode: 'gpay', words: ['gpay', 'g pay', 'google pay', 'googlepay', 'okaxis', 'okhdfcbank', 'okicici', 'oksbi'] },
  { mode: 'phonepe', words: ['phonepe', 'phone pe', 'ybl', 'ibl', 'axl'] },
  { mode: 'paytm', words: ['paytm', 'pay tm'] },
  { mode: 'card', words: ['credit card', 'debit card', 'card', 'visa', 'mastercard', 'rupay', 'amex', 'cc'] },
  { mode: 'cash', words: ['cash', 'notes'] },
  { mode: 'upi', words: ['upi', 'vpa', 'bhim', 'cred'] },
  { mode: 'bank', words: ['neft', 'imps', 'rtgs', 'netbanking', 'net banking', 'bank transfer', 'bank', 'a/c', 'acct', 'account'] },
]

const INCOME_WORDS = ['received', 'credited', 'salary', 'refund', 'cashback', 'income', 'got paid', 'bonus', 'dividend', 'interest credited', 'deposited', 'won', 'reimbursed', 'settlement received', 'earned', 'client paid']
const BUSINESS_WORDS = ['business expense', 'for business', 'company expense', 'office expense', 'for work', 'client meeting', 'workshop expense', 'beyond tatva']

// Stop/filler words stripped from conversational speech to isolate the real item/merchant
const FILLER_WORDS = new Set([
  // Hedges & fillers
  'maybe', 'probably', 'actually', 'basically', 'honestly', 'literally', 'just', 'like', 'uh', 'um', 'er', 'ah', 'hmm',
  'well', 'so', 'okay', 'ok', 'hey', 'hi', 'hello', 'yo', 'bro', 'actually', 'apparently', 'kind', 'sort', 'of', 'bit',
  'thing', 'stuff', 'something', 'somewhere', 'somewhat', 'around', 'about', 'approx', 'approximately', 'almost',
  'roughly', 'nearly', 'exactly', 'only', 'total', 'worth', 'amount', 'price', 'cost', 'costed', 'value', 'money',
  // Pronouns & determiners
  'i', 'me', 'my', 'mine', 'we', 'us', 'our', 'you', 'your', 'he', 'him', 'his', 'she', 'her', 'they', 'them', 'their',
  'it', 'its', 'this', 'that', 'these', 'those', 'a', 'an', 'the', 'some', 'any', 'one', 'no', 'not', 'very', 'really',
  'today', 'todays', 'yesterday', 'yday', 'tdy', 'tonight', 'morning', 'afternoon', 'evening', 'night', 'earlier',
  'now', 'later', 'ago', 'last', 'day', 'before', 'after', 'then', 'when', 'where', 'while', 'during', 'on', 'in',
  // Conversational verbs
  'had', 'have', 'has', 'having', 'got', 'get', 'getting', 'gave', 'give', 'giving', 'took', 'take', 'taking',
  'ate', 'eat', 'eating', 'drank', 'drink', 'drinking', 'went', 'go', 'going', 'came', 'come', 'spent', 'spend', 'spending',
  'paid', 'pay', 'paying', 'bought', 'buy', 'buying', 'purchased', 'purchase', 'ordered', 'order', 'booked', 'book',
  'filled', 'fill', 'sent', 'send', 'transferred', 'transfer', 'charged', 'charge', 'billed', 'put', 'did', 'done',
  'was', 'were', 'is', 'am', 'are', 'be', 'been', 'will', 'would', 'could', 'should', 'can', 'may', 'might', 'need',
  'want', 'wanted', 'forgot', 'remember', 'think', 'guess', 'suppose', 'please', 'pls', 'plz', 'can', 'log', 'add',
  'save', 'track', 'record', 'note', 'enter', 'entry', 'expense', 'expenses', 'transaction', 'payment', 'payments',
  'receive', 'received', 'credit', 'credited', 'debit', 'debited', 'earn', 'earned', 'refunded', 'deposit', 'deposited',
  // Prepositions & conjunctions
  'at', 'to', 'for', 'from', 'by', 'via', 'using', 'through', 'thru', 'with', 'without', 'into', 'onto', 'over', 'under',
  'and', 'or', 'but', 'also', 'plus', 'too', 'as', 'if', 'because', 'since', 'than', 'per', 'each',
  // Currency & payment words
  'rupee', 'rupees', 'rs', 'inr', 'buck', 'bucks', 'paisa', 'paise', 'upi', 'vpa', 'bhim', 'cred',
  'gpay', 'google', 'pay', 'googlepay', 'phonepe', 'phone', 'pe', 'paytm', 'card', 'credit', 'debit', 'visa',
  'mastercard', 'rupay', 'amex', 'cash', 'bank', 'account', 'acct', 'netbanking', 'neft', 'imps', 'rtgs',
  'wallet', 'app', 'online', 'mode', 'method', 'using', 'business', 'personal', 'company',
  // Common Indian bank filler noise
  'hdfc', 'icici', 'sbi', 'axis', 'kotak', 'idfc', 'canara', 'bob',
  // Leftover spoken number glue
  'hundred', 'thousand', 'lakh', 'lac', 'k', 'fifty', 'twenty', 'thirty', 'forty', 'sixty', 'seventy', 'eighty', 'ninety',
])

const WORD_UNITS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
}

const WORD_SCALES = { hundred: 100, thousand: 1000, k: 1000, lakh: 100000, lac: 100000 }

/** Convert spoken English number phrases like "four hundred fifty" or "two thousand" into digits. */
function normalizeSpokenNumbers(text) {
  let s = String(text || '').replace(/\ba\s+hundred\b/gi, '100').replace(/\ba\s+thousand\b/gi, '1000')
  s = s.replace(/\b(\d+)\s+hundred\b/gi, (_, n) => String(Number(n) * 100))
  s = s.replace(/\b(\d+(?:\.\d+)?)\s+thousand\b/gi, (_, n) => String(Math.round(Number(n) * 1000)))
  s = s.replace(/\b(\d+(?:\.\d+)?)\s+lakhs?\b/gi, (_, n) => String(Math.round(Number(n) * 100000)))

  const tokens = s.split(/(\s+|[,.;!?]+)/)
  const out = []
  let acc = null
  let total = 0

  const flush = (trailingSpace = false) => {
    if (acc !== null || total > 0) {
      out.push(String(total + (acc || 0)) + (trailingSpace ? ' ' : ''))
      acc = null
      total = 0
    }
  }

  for (const tok of tokens) {
    const low = tok.toLowerCase()
    if (!tok.trim() || /^[,.;!?]+$/.test(tok)) {
      if (acc !== null || total > 0) {
        if (/^[,.;!?]+$/.test(tok)) { flush(false); out.push(tok) }
      } else {
        out.push(tok)
      }
      continue
    }
    if (low === 'and' && (acc !== null || total > 0)) continue
    if (low in WORD_UNITS) {
      if (acc === null) acc = WORD_UNITS[low]
      else if (acc >= 20 && WORD_UNITS[low] < 10) acc += WORD_UNITS[low]
      else if (acc >= 1 && acc <= 9 && WORD_UNITS[low] >= 10) {
        // Indian English shorthand: "four fifty" -> 450
        total += acc * 100
        acc = WORD_UNITS[low]
      } else {
        flush(true)
        acc = WORD_UNITS[low]
      }
    } else if (low in WORD_SCALES) {
      const scale = WORD_SCALES[low]
      const base = acc === null ? 1 : acc
      if (scale === 100) {
        acc = base * 100
      } else {
        total += base * scale
        acc = null
      }
    } else if (/^\d+$/.test(low) && low.length <= 2 && acc !== null && acc >= 1 && acc <= 9) {
      // "four 50" -> 450
      total += acc * 100
      acc = Number(low)
    } else {
      flush(true)
      out.push(tok)
    }
  }
  flush(false)
  return out.join('').replace(/\s+/g, ' ').trim()
}

export function inferCategory(text, customCategories = []) {
  const lower = String(text || '').toLowerCase()
  for (const cc of customCategories) {
    if (cc.label && lower.includes(cc.label.toLowerCase())) return cc.slug
  }
  for (const group of CATEGORY_KEYWORDS) {
    for (const word of group.words) {
      if (word.includes(' ')) {
        if (lower.includes(word)) return group.id
      } else {
        const rx = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
        if (rx.test(lower)) return group.id
      }
    }
  }
  // Substring fallback for brand handles like "SWIGGYONLINE" or "ZOMATOPAY"
  for (const group of CATEGORY_KEYWORDS) {
    for (const word of group.words) {
      if (word.length >= 4 && lower.includes(word)) return group.id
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
  if (/\btoday\b|\btdy\b|\btonight\b/.test(lower)) {
    return { date: getLocalDateStr(d), label: 'Today', matched: true }
  }
  const iso = lower.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/)
  if (iso) {
    const dt = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12)
    return { date: getLocalDateStr(dt), label: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), matched: true }
  }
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
  // 1. Explicit currency prefix or suffix (₹450, Rs. 450, 450 rupees, 450 rs)
  const curPre = s.match(/(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i)
  if (curPre) return parseFloat(curPre[1].replace(/,/g, ''))
  const curPost = s.match(/\b([0-9][0-9,]*(?:\.\d{1,2})?)\s*(?:rupees?|rs\.?|inr|bucks?)\b/i)
  if (curPost) return parseFloat(curPost[1].replace(/,/g, ''))
  // 2. Amount with k suffix (e.g. 1.5k, 2k)
  const kMatch = s.match(/\b(\d+(?:\.\d+)?)\s*k\b/i)
  if (kMatch) return parseFloat(kMatch[1]) * 1000
  // 3. Remove dates/account masks/long IDs before picking bare number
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
  for (const raw of nums) {
    const val = parseFloat(raw.replace(/,/g, ''))
    if (val > 0 && val < 100000000) return val
  }
  return 0
}

function titleCase(str) {
  return str.split(' ').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' ')
}

/** Aggressively strip conversational fillers so "maybe today I had a coffee for 450 rupees, I paid through Google Pay" -> "Coffee". */
function extractCleanItem(text) {
  let s = String(text || '')
    // Strip known multi-word payment/business phrases first
    .replace(/\b(google\s+pay|phone\s+pe|pay\s+tm|credit\s+card|debit\s+card|bank\s+transfer|net\s+banking|day\s+before\s+yesterday|day\s+before|business\s+expense|for\s+business|company\s+expense|office\s+expense|for\s+work|got\s+paid|paid\s+through|paid\s+via|paid\s+using|paid\s+with|paid\s+by|i\s+paid|i\s+spent|i\s+had|i\s+bought|i\s+ordered|i\s+got|i\s+received)\b/gi, ' ')
    // Strip dates and numbers
    .replace(/\b20\d{2}-\d{1,2}-\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?\b/g, ' ')
    .replace(/(?:₹|rs\.?|inr)\s*[0-9][0-9,]*(?:\.\d{1,2})?/gi, ' ')
    .replace(/\b[0-9][0-9,]*(?:\.\d{1,2})?\s*(?:k|rupees?|rs\.?|inr|bucks?)?\b/gi, ' ')
    .replace(/[,.;!?:"()\[\]{}/\\]+/g, ' ')
    .replace(/'s\b/gi, '')
    .trim()

  const words = s
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-zA-Z0-9&]+|[^a-zA-Z0-9&]+$/g, ''))
    .filter((w) => w.length >= 2 && !FILLER_WORDS.has(w.toLowerCase()))

  // Dedupe repeated words while keeping order
  const seen = new Set()
  const unique = []
  for (const w of words) {
    const low = w.toLowerCase()
    if (!seen.has(low)) {
      seen.add(low)
      unique.push(w)
    }
  }
  return titleCase(unique.slice(0, 4).join(' '))
}

/** Parse one natural-language clause into a clean transaction object. */
export function parseQuickText(input, customCategories = []) {
  const raw = String(input || '').trim()
  if (!raw) return null
  const text = normalizeSpokenNumbers(raw)
  const lower = text.toLowerCase()
  const amount = extractAmount(text)
  const { date, label: dateLabel, matched: dateMatched } = parseDateToken(text)
  const isIncome = INCOME_WORDS.some((w) => lower.includes(w))
  const isBusiness = BUSINESS_WORDS.some((w) => lower.includes(w))
  const tx_type = isIncome ? 'income' : 'expense'
  const category = isIncome ? (lower.includes('salary') ? 'salary' : 'income') : inferCategory(text, customCategories)
  const rawMode = inferPaymentMode(text)
  const payment_mode = rawMode || 'upi'

  let merchant = extractCleanItem(text)
  if (!merchant) {
    if (isIncome) merchant = lower.includes('salary') ? 'Salary' : 'Income'
    else {
      const catObj = CATEGORY_KEYWORDS.find((c) => c.id === category)
      merchant = catObj ? titleCase(category) : 'Expense'
    }
  }

  return {
    tx_type,
    amount,
    merchant,
    description: merchant, // Clean title, NOT noisy filler speech!
    raw_input: raw,
    category,
    date,
    dateLabel,
    dateMatched,
    payment_mode,
    payment_mode_explicit: !!rawMode,
    ledger: isBusiness ? 'business' : 'personal',
    source: 'voice_nlp',
    confidence: amount > 0 && merchant !== 'Expense' ? 0.9 : (amount > 0 ? 0.72 : 0.3),
  }
}

/**
 * Split multi-item conversational speech into separate transactions:
 *   "coffee for 250 and auto 120 today via gpay"
 *   -> [Coffee ₹250 GPay Today, Auto ₹120 GPay Today]
 */
export function parseNaturalUtterance(input, customCategories = []) {
  const raw = String(input || '').trim()
  if (!raw) return []

  // Bank SMS? Handle directly as single alert
  if (/\b(debited|credited|a\/c|upi\/|avl bal|utr|ref no)\b/i.test(raw)) {
    const sms = parseIndianSms(raw, customCategories)
    return sms && !sms.ignored ? [sms] : []
  }

  const normalized = normalizeSpokenNumbers(raw)
  const globalDate = parseDateToken(normalized)
  const globalMode = inferPaymentMode(normalized)
  const globalBiz = BUSINESS_WORDS.some((w) => normalized.toLowerCase().includes(w))

  // Split only when each chunk looks like its own amount-bearing item
  const parts = normalized
    .split(/\s*(?:,\s*(?:and|then|also|plus)?|\band\b|\bthen\b|\balso\b|\bplus\b|;)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean)

  const withAmounts = parts.filter((p) => extractAmount(p) > 0)
  if (withAmounts.length >= 2) {
    return withAmounts.map((part) => {
      const p = parseQuickText(part, customCategories)
      return {
        ...p,
        date: p.dateMatched ? p.date : globalDate.date,
        dateLabel: p.dateMatched ? p.dateLabel : globalDate.label,
        payment_mode: p.payment_mode_explicit ? p.payment_mode : (globalMode || p.payment_mode),
        ledger: globalBiz ? 'business' : p.ledger,
        raw_input: raw,
      }
    })
  }

  const single = parseQuickText(raw, customCategories)
  return single ? [single] : []
}

/** Parse Indian bank / UPI SMS alerts into structured transactions. */
export function parseIndianSms(smsText, customCategories = []) {
  const raw = String(smsText || '').trim()
  if (!raw) return null
  const lower = raw.toLowerCase()

  if (/\botp\b|\bverification code\b|\bdo not share\b/i.test(raw) && !/debited|credited/i.test(raw)) {
    return { ignored: true, reason: 'OTP / verification message' }
  }

  const amount = extractAmount(raw)
  if (!(amount > 0)) return { ignored: true, reason: 'No transaction amount found' }

  const isCredit = /\b(credited|received|deposited|refund|cashback)\b/i.test(raw) && !/\bdebited\b/i.test(raw)
  const tx_type = isCredit ? 'income' : 'expense'
  const { date, label: dateLabel } = parseDateToken(raw)
  const payment_mode = inferPaymentMode(raw) || 'upi'

  const refMatch = raw.match(/(?:UPI\/(?:DR|CR)\/|Ref(?:erence)?\s*(?:No\.?|#|:)?\s*|UTR\s*(?:No\.?|#|:)?\s*)([A-Za-z0-9]{6,22})/i)
  const external_ref = refMatch ? `sms:${refMatch[1].toUpperCase()}` : `sms:${date}:${amount}:${raw.slice(0, 40).replace(/\W+/g, '').toLowerCase()}`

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
    dateLabel,
    payment_mode,
    external_ref,
    source: 'sms_webhook',
  }
}
