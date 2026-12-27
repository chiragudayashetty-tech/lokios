// Bulk CSV / bank statement parser with auto column detection & dedup keys.
import { inferCategory, inferPaymentMode, parseIndianSms } from '@/lib/utils/nlpParser'
import { getLocalDateStr } from '@/lib/utils/dates'

function splitCsvLine(line) {
  const out = []
  let cur = ''
  let inQ = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i++ }
      else inQ = !inQ
    } else if ((ch === ',' || ch === '\t') && !inQ) {
      out.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur.trim())
  return out
}

function normalizeDate(raw) {
  const s = String(raw || '').trim()
  if (!s) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/)
  if (dmy) {
    let yr = Number(dmy[3])
    if (yr < 100) yr += 2000
    const m = String(dmy[2]).padStart(2, '0')
    const d = String(dmy[1]).padStart(2, '0')
    return `${yr}-${m}-${d}`
  }
  const dt = new Date(s)
  if (!Number.isNaN(dt.getTime())) return getLocalDateStr(dt)
  return ''
}

function parseNum(raw) {
  if (raw == null) return 0
  const cleaned = String(raw).replace(/[₹$,\s]/g, '').replace(/Cr$/i, '').replace(/Dr$/i, '')
  const n = parseFloat(cleaned)
  return Number.isFinite(n) ? n : 0
}

function hashKey(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16)
}

/**
 * Parse a bank/UPI CSV export into preview rows ready for user review & import.
 * Handles HDFC, ICICI, SBI, Axis, Kotak, PhonePe, GPay, and generic CSVs.
 */
export function parseStatementCsv(text, customCategories = []) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean)
  if (lines.length < 2) return []

  // Find header row (skip bank preamble lines)
  let headerIdx = 0
  for (let i = 0; i < Math.min(lines.length, 20); i++) {
    const low = lines[i].toLowerCase()
    if ((low.includes('date') || low.includes('txn')) && (low.includes('amount') || low.includes('debit') || low.includes('withdrawal') || low.includes('narration') || low.includes('description'))) {
      headerIdx = i
      break
    }
  }

  const headers = splitCsvLine(lines[headerIdx]).map((h) => h.toLowerCase())
  const col = (...names) => headers.findIndex((h) => names.some((n) => h.includes(n)))

  const iDate = col('txn date', 'transaction date', 'value date', 'date')
  const iDesc = col('narration', 'description', 'particular', 'merchant', 'details', 'remark', 'title')
  const iDebit = col('debit', 'withdrawal', 'spent', 'dr')
  const iCredit = col('credit', 'deposit', 'received', 'cr')
  const iAmount = col('amount')
  const iType = col('type', 'dr/cr')
  const iRef = col('ref', 'utr', 'chq', 'transaction id', 'id')
  const iMode = col('payment', 'mode', 'method', 'app')

  const rows = []
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i])
    if (cells.length < 2) continue
    const date = normalizeDate(iDate >= 0 ? cells[iDate] : cells[0])
    if (!date) continue

    const desc = (iDesc >= 0 ? cells[iDesc] : cells[1] || '').replace(/\s+/g, ' ').trim()
    let amount = 0
    let tx_type = 'expense'

    if (iDebit >= 0 || iCredit >= 0) {
      const dr = iDebit >= 0 ? parseNum(cells[iDebit]) : 0
      const cr = iCredit >= 0 ? parseNum(cells[iCredit]) : 0
      if (dr > 0) { amount = dr; tx_type = 'expense' }
      else if (cr > 0) { amount = cr; tx_type = 'income' }
    }
    if (amount === 0 && iAmount >= 0) {
      const rawAmt = cells[iAmount] || ''
      const v = parseNum(rawAmt)
      if (v !== 0) {
        amount = Math.abs(v)
        const typeStr = (iType >= 0 ? cells[iType] : '').toLowerCase()
        if (v < 0 || /dr|debit|sent|paid|expense/.test(typeStr)) tx_type = 'expense'
        else if (/cr|credit|received|income/.test(typeStr) || /cr$/i.test(rawAmt)) tx_type = 'income'
      }
    }
    if (!(amount > 0)) continue

    const refRaw = iRef >= 0 ? cells[iRef] : ''
    const external_ref = refRaw ? `imp:${refRaw.trim()}` : `imp:${hashKey(`${date}|${amount}|${desc}`)}`
    const payment_mode = (iMode >= 0 && cells[iMode] ? inferPaymentMode(cells[iMode]) || cells[iMode].toLowerCase() : '') || inferPaymentMode(desc) || 'bank'
    const merchant = desc.split(/[\/|,-]/)[0]?.trim().slice(0, 40) || (tx_type === 'income' ? 'Credit' : 'Payment')
    const category = tx_type === 'income' ? (/salary/i.test(desc) ? 'salary' : 'income') : inferCategory(desc, customCategories)

    rows.push({
      id: external_ref,
      date,
      amount: Number(amount.toFixed(2)),
      tx_type,
      merchant,
      description: desc || merchant,
      category,
      payment_mode,
      external_ref,
      source: 'statement_import',
      selected: true,
    })
  }
  return rows
}

/** Parse pasted multi-line SMS / bank alert messages. */
export function parseMultiLineAlerts(text, customCategories = []) {
  const blocks = String(text || '').split(/\n{2,}|\n(?=.*\b(?:rs\.?|inr|₹|debited|credited)\b)/i).map((b) => b.trim()).filter(Boolean)
  const out = []
  for (const block of blocks) {
    const p = parseIndianSms(block, customCategories)
    if (p && !p.ignored) out.push({ ...p, id: p.external_ref, selected: true })
  }
  return out
}
