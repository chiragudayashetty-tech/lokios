// Indian Personal Finance Calculators: Income Tax (Old vs New Regime), FD, RD, SIP.

/** India Income Tax calculator (FY 2025-26 / 2026-27 rules with cess). */
export function calcIndiaTax({
  annualIncome = 0,
  ded80C = 0,
  ded80D = 0,
  hra = 0,
  nps80CCD = 0,
  homeLoanInterest = 0,
  otherDeductions = 0,
}) {
  const gross = Math.max(0, Number(annualIncome) || 0)

  // New Regime (Section 115BAC revised slabs, ₹75,000 standard deduction, ₹12L rebate)
  const newStdDed = Math.min(75000, gross)
  const newTaxable = Math.max(0, gross - newStdDed)
  const newSlabs = [
    [0, 400000, 0],
    [400000, 800000, 0.05],
    [800000, 1200000, 0.10],
    [1200000, 1600000, 0.15],
    [1600000, 2000000, 0.20],
    [2000000, 2400000, 0.25],
    [2400000, Infinity, 0.30],
  ]
  let newBase = slabTax(newTaxable, newSlabs)
  // Section 87A rebate up to ₹12,00,000 taxable income (max ₹60,000) with marginal relief
  if (newTaxable <= 1200000) {
    newBase = 0
  } else if (newTaxable <= 1275000) {
    const excess = newTaxable - 1200000
    if (newBase > excess) newBase = excess
  }
  const newCess = Math.round(newBase * 0.04)
  const newTotal = Math.round(newBase + newCess)

  // Old Regime (₹50,000 std deduction + exemptions/deductions)
  const oldStdDed = Math.min(50000, gross)
  const totalDed =
    oldStdDed +
    Math.min(150000, Math.max(0, Number(ded80C) || 0)) +
    Math.min(100000, Math.max(0, Number(ded80D) || 0)) +
    Math.max(0, Number(hra) || 0) +
    Math.min(50000, Math.max(0, Number(nps80CCD) || 0)) +
    Math.min(200000, Math.max(0, Number(homeLoanInterest) || 0)) +
    Math.max(0, Number(otherDeductions) || 0)

  const oldTaxable = Math.max(0, gross - totalDed)
  const oldSlabs = [
    [0, 250000, 0],
    [250000, 500000, 0.05],
    [500000, 1000000, 0.20],
    [1000000, Infinity, 0.30],
  ]
  let oldBase = slabTax(oldTaxable, oldSlabs)
  if (oldTaxable <= 500000) oldBase = 0
  const oldCess = Math.round(oldBase * 0.04)
  const oldTotal = Math.round(oldBase + oldCess)

  const savings = Math.abs(oldTotal - newTotal)
  const better = newTotal <= oldTotal ? 'new' : 'old'

  return {
    gross,
    newRegime: { stdDed: newStdDed, taxable: Math.round(newTaxable), baseTax: Math.round(newBase), cess: newCess, total: newTotal },
    oldRegime: { totalDed: Math.round(totalDed), taxable: Math.round(oldTaxable), baseTax: Math.round(oldBase), cess: oldCess, total: oldTotal },
    better,
    savings: Math.round(savings),
  }
}

function slabTax(taxable, slabs) {
  let tax = 0
  for (const [low, high, rate] of slabs) {
    if (taxable > low) {
      tax += (Math.min(taxable, high) - low) * rate
    }
  }
  return tax
}

/** Fixed Deposit calculator. */
export function calcFD({ principal = 100000, rate = 7, years = 3, compounding = 4 }) {
  const P = Math.max(0, Number(principal) || 0)
  const r = Math.max(0, Number(rate) || 0) / 100
  const t = Math.max(0, Number(years) || 0)
  const n = Math.max(1, Number(compounding) || 4)
  const maturity = P * Math.pow(1 + r / n, n * t)
  return { principal: Math.round(P), maturity: Math.round(maturity), interest: Math.round(maturity - P) }
}

/** Recurring Deposit calculator (quarterly compounding standard for Indian banks). */
export function calcRD({ monthly = 5000, rate = 6.8, months = 24 }) {
  const R = Math.max(0, Number(monthly) || 0)
  const r = Math.max(0, Number(rate) || 0) / 100
  const n = Math.max(1, Math.round(Number(months) || 12))
  // Each installment compounds quarterly for remaining quarters
  let maturity = 0
  for (let k = 0; k < n; k++) {
    const remainingYears = (n - k) / 12
    maturity += R * Math.pow(1 + r / 4, 4 * remainingYears)
  }
  const invested = R * n
  return { invested: Math.round(invested), maturity: Math.round(maturity), interest: Math.round(maturity - invested) }
}

/** SIP Calculator (monthly investment, expected annual return %, years). */
export function calcSIP({ monthly = 5000, rate = 12, years = 10 }) {
  const P = Math.max(0, Number(monthly) || 0)
  const i = Math.max(0, Number(rate) || 0) / 100 / 12
  const n = Math.max(1, Math.round((Number(years) || 1) * 12))
  const maturity = i === 0 ? P * n : P * ((Math.pow(1 + i, n) - 1) / i) * (1 + i)
  const invested = P * n
  return { invested: Math.round(invested), maturity: Math.round(maturity), gains: Math.round(maturity - invested) }
}
