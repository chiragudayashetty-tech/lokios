'use client'

import { useMemo, useState } from 'react'
import { Trash2, Plus, Target, PiggyBank, Calculator } from 'lucide-react'
import Tap from '@/components/ui/Tap'
import SavingsPanel from '@/components/budget/SavingsPanel'
import { useOSSlice } from '@/lib/context/OSContext'
import { useTable } from '@/lib/hooks/useTable'
import { celebrateBig, celebrateSmall } from '@/lib/utils/celebrate'
import { formatMoney } from '@/lib/utils/money'
import { calcIndiaTax, calcFD, calcRD, calcSIP } from '@/lib/utils/calculators'

function GoalCard({ goal, goals, check }) {
  const done = goal.status === 'completed'
  const pct = done ? 100 : Math.round(goal.progress || 0)
  const setProgress = async (value) => {
    const res = await goals.update(goal.id, { progress: value })
    check(res)
    if (!res.error && value > pct) celebrateSmall(0.5, 0.6)
  }
  const toggleGoal = async () => {
    const res = await goals.update(goal.id, done
      ? { status: 'active', completed_at: null, progress: 0 }
      : { status: 'completed', completed_at: new Date().toISOString(), progress: 100 })
    check(res)
    if (!res.error && !done) celebrateBig()
  }
  return (
    <section className={`goal-card lm-card ${done ? 'opacity-65' : ''}`}>
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <h2 className={`text-base font-semibold ${done ? 'line-through text-zinc-400' : 'text-zinc-100'}`}>{goal.title}</h2>
          <p className="text-xs text-zinc-400">{pct}%{goal.deadline && ` · by ${goal.deadline.slice(0, 10)}`}</p>
        </div>
        <Tap className={`btn btn-sm ${!done && pct === 100 ? 'btn-primary' : 'btn-ghost'}`} onTap={toggleGoal}>{done ? 'Reopen' : 'Done'}</Tap>
        <button type="button" onClick={async () => confirm(`Delete "${goal.title}"?`) && check(await goals.remove(goal.id))} aria-label={`Delete ${goal.title}`} className="text-zinc-500 p-2 bg-transparent border-0 cursor-pointer"><Trash2 size={15} /></button>
      </div>
      {!done && (
        <div className="goal-steps" role="group" aria-label={`${goal.title} progress, ${pct}%`}>
          {Array.from({ length: 10 }, (_, i) => (i + 1) * 10).map((v) => (
            <Tap key={v} className={pct >= v ? 'is-on' : ''} label={`${v}%`} onTap={() => setProgress(pct === v ? v - 10 : v)} />
          ))}
        </div>
      )}
    </section>
  )
}

function CalculatorsPanel() {
  const [calc, setCalc] = useState('tax')
  const [taxIn, setTaxIn] = useState({ annualIncome: 1200000, ded80C: 150000, ded80D: 25000, hra: 0, nps80CCD: 0, homeLoanInterest: 0 })
  const [fdIn, setFdIn] = useState({ principal: 100000, rate: 7.1, years: 3, compounding: 4 })
  const [rdIn, setRdIn] = useState({ monthly: 5000, rate: 6.8, months: 24 })
  const [sipIn, setSipIn] = useState({ monthly: 5000, rate: 12, years: 10 })

  const tax = useMemo(() => calcIndiaTax(taxIn), [taxIn])
  const fd = useMemo(() => calcFD(fdIn), [fdIn])
  const rd = useMemo(() => calcRD(rdIn), [rdIn])
  const sip = useMemo(() => calcSIP(sipIn), [sipIn])

  return (
    <div className="space-y-4">
      <div className="lm-seg">
        {[['tax', 'Income Tax'], ['fd', 'FD'], ['rd', 'RD'], ['sip', 'SIP']].map(([id, label]) => (
          <button key={id} type="button" onClick={() => setCalc(id)} className={`lm-seg-btn ${calc === id ? 'is-active' : ''}`}>{label}</button>
        ))}
      </div>

      {calc === 'tax' && (
        <div className="lm-card space-y-4">
          <div>
            <h2 className="text-base font-bold text-white">India Income Tax (Old vs New Regime)</h2>
            <p className="text-xs text-zinc-400">Includes standard deduction, 87A rebate & 4% cess (FY 2025–26 / 26–27 slabs).</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {[
              ['annualIncome', 'Annual gross income (₹)'],
              ['ded80C', '80C (max ₹1.5L, old regime)'],
              ['ded80D', '80D health insurance (old)'],
              ['hra', 'HRA exemption (old)'],
              ['nps80CCD', 'NPS 80CCD(1B) (max ₹50k)'],
              ['homeLoanInterest', 'Home loan interest (max ₹2L)'],
            ].map(([k, label]) => (
              <label key={k} className="text-[11px] text-zinc-400 space-y-1">
                <span>{label}</span>
                <input className="lm-input num" type="number" value={taxIn[k]} onChange={(e) => setTaxIn((x) => ({ ...x, [k]: Number(e.target.value) || 0 }))} />
              </label>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 gap-3 pt-1">
            <div className={`p-4 rounded-2xl border ${tax.better === 'new' ? 'border-[var(--lm-accent)] bg-white/[0.04]' : 'border-white/[0.08]'}`}>
              <div className="flex justify-between items-center"><span className="text-xs font-bold text-zinc-300">New Regime</span>{tax.better === 'new' && <span className="lm-badge lm-badge-accent">Better</span>}</div>
              <div className="text-2xl font-extrabold text-white num mt-1">{formatMoney(tax.newRegime.total)}</div>
              <div className="text-[11px] text-zinc-400 mt-1">Taxable: {formatMoney(tax.newRegime.taxable)} · Cess: {formatMoney(tax.newRegime.cess)}</div>
            </div>
            <div className={`p-4 rounded-2xl border ${tax.better === 'old' ? 'border-[var(--lm-accent)] bg-white/[0.04]' : 'border-white/[0.08]'}`}>
              <div className="flex justify-between items-center"><span className="text-xs font-bold text-zinc-300">Old Regime</span>{tax.better === 'old' && <span className="lm-badge lm-badge-accent">Better</span>}</div>
              <div className="text-2xl font-extrabold text-white num mt-1">{formatMoney(tax.oldRegime.total)}</div>
              <div className="text-[11px] text-zinc-400 mt-1">Taxable: {formatMoney(tax.oldRegime.taxable)} · Cess: {formatMoney(tax.oldRegime.cess)}</div>
            </div>
          </div>
          <p className="text-xs font-semibold" style={{ color: 'var(--lm-accent-soft)' }}>
            {tax.savings > 0 ? `${tax.better === 'new' ? 'New' : 'Old'} regime saves you ${formatMoney(tax.savings)} per year.` : 'Both regimes result in the same tax.'}
          </p>
        </div>
      )}

      {calc === 'fd' && (
        <div className="lm-card space-y-4">
          <h2 className="text-base font-bold text-white">Fixed Deposit (FD) Calculator</h2>
          <div className="grid sm:grid-cols-3 gap-2.5">
            <label className="text-[11px] text-zinc-400 space-y-1"><span>Principal (₹)</span><input className="lm-input num" type="number" value={fdIn.principal} onChange={(e) => setFdIn((x) => ({ ...x, principal: Number(e.target.value) || 0 }))} /></label>
            <label className="text-[11px] text-zinc-400 space-y-1"><span>Interest rate (% p.a.)</span><input className="lm-input num" type="number" step="0.1" value={fdIn.rate} onChange={(e) => setFdIn((x) => ({ ...x, rate: Number(e.target.value) || 0 }))} /></label>
            <label className="text-[11px] text-zinc-400 space-y-1"><span>Tenure (years)</span><input className="lm-input num" type="number" step="0.5" value={fdIn.years} onChange={(e) => setFdIn((x) => ({ ...x, years: Number(e.target.value) || 0 }))} /></label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="p-3 rounded-2xl bg-white/[0.04]"><div className="text-[11px] text-zinc-400">Invested</div><div className="text-base font-extrabold text-white num">{formatMoney(fd.principal)}</div></div>
            <div className="p-3 rounded-2xl bg-white/[0.04]"><div className="text-[11px] text-zinc-400">Interest</div><div className="text-base font-extrabold text-emerald-400 num">{formatMoney(fd.interest)}</div></div>
            <div className="p-3 rounded-2xl bg-white/[0.04]"><div className="text-[11px] text-zinc-400">Maturity</div><div className="text-base font-extrabold text-white num">{formatMoney(fd.maturity)}</div></div>
          </div>
        </div>
      )}

      {calc === 'rd' && (
        <div className="lm-card space-y-4">
          <h2 className="text-base font-bold text-white">Recurring Deposit (RD) Calculator</h2>
          <div className="grid sm:grid-cols-3 gap-2.5">
            <label className="text-[11px] text-zinc-400 space-y-1"><span>Monthly deposit (₹)</span><input className="lm-input num" type="number" value={rdIn.monthly} onChange={(e) => setRdIn((x) => ({ ...x, monthly: Number(e.target.value) || 0 }))} /></label>
            <label className="text-[11px] text-zinc-400 space-y-1"><span>Interest rate (% p.a.)</span><input className="lm-input num" type="number" step="0.1" value={rdIn.rate} onChange={(e) => setRdIn((x) => ({ ...x, rate: Number(e.target.value) || 0 }))} /></label>
            <label className="text-[11px] text-zinc-400 space-y-1"><span>Tenure (months)</span><input className="lm-input num" type="number" value={rdIn.months} onChange={(e) => setRdIn((x) => ({ ...x, months: Number(e.target.value) || 1 }))} /></label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="p-3 rounded-2xl bg-white/[0.04]"><div className="text-[11px] text-zinc-400">Invested</div><div className="text-base font-extrabold text-white num">{formatMoney(rd.invested)}</div></div>
            <div className="p-3 rounded-2xl bg-white/[0.04]"><div className="text-[11px] text-zinc-400">Interest</div><div className="text-base font-extrabold text-emerald-400 num">{formatMoney(rd.interest)}</div></div>
            <div className="p-3 rounded-2xl bg-white/[0.04]"><div className="text-[11px] text-zinc-400">Maturity</div><div className="text-base font-extrabold text-white num">{formatMoney(rd.maturity)}</div></div>
          </div>
        </div>
      )}

      {calc === 'sip' && (
        <div className="lm-card space-y-4">
          <h2 className="text-base font-bold text-white">SIP Wealth Calculator</h2>
          <div className="grid sm:grid-cols-3 gap-2.5">
            <label className="text-[11px] text-zinc-400 space-y-1"><span>Monthly SIP (₹)</span><input className="lm-input num" type="number" value={sipIn.monthly} onChange={(e) => setSipIn((x) => ({ ...x, monthly: Number(e.target.value) || 0 }))} /></label>
            <label className="text-[11px] text-zinc-400 space-y-1"><span>Expected return (% p.a.)</span><input className="lm-input num" type="number" step="0.5" value={sipIn.rate} onChange={(e) => setSipIn((x) => ({ ...x, rate: Number(e.target.value) || 0 }))} /></label>
            <label className="text-[11px] text-zinc-400 space-y-1"><span>Duration (years)</span><input className="lm-input num" type="number" value={sipIn.years} onChange={(e) => setSipIn((x) => ({ ...x, years: Number(e.target.value) || 1 }))} /></label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="p-3 rounded-2xl bg-white/[0.04]"><div className="text-[11px] text-zinc-400">Invested</div><div className="text-base font-extrabold text-white num">{formatMoney(sip.invested)}</div></div>
            <div className="p-3 rounded-2xl bg-white/[0.04]"><div className="text-[11px] text-zinc-400">Est. Gains</div><div className="text-base font-extrabold text-emerald-400 num">{formatMoney(sip.gains)}</div></div>
            <div className="p-3 rounded-2xl bg-white/[0.04]"><div className="text-[11px] text-zinc-400">Total Value</div><div className="text-base font-extrabold text-white num">{formatMoney(sip.maturity)}</div></div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function GoalsPage() {
  const { user } = useOSSlice('auth')
  const goals = useTable('goals', user?.id)
  const [tab, setTab] = useState('savings') // savings | goals | calculators
  const [title, setTitle] = useState('')
  const [deadline, setDeadline] = useState('')
  const [error, setError] = useState('')

  const check = ({ error: e }) => setError(e ? `Not saved: ${e.message}` : '')
  const add = async (e) => {
    e.preventDefault()
    if (!title.trim()) return
    const res = await goals.insert({ title: title.trim(), deadline: deadline || null, type: 'side_quest' })
    check(res)
    if (!res.error) { setTitle(''); setDeadline('') }
  }

  return (
    <div className="page-container space-y-5">
      <header>
        <h1 className="text-2xl font-extrabold text-white tracking-tight">Goals & Tools</h1>
        <p className="text-xs text-slate-400">Savings jars, personal goals, India tax, FD, RD & SIP calculators</p>
      </header>

      <div className="lm-scroll-x">
        <button type="button" onClick={() => setTab('savings')} className={`lm-chip ${tab === 'savings' ? 'is-active' : ''}`}><PiggyBank size={13} /> Savings Jars</button>
        <button type="button" onClick={() => setTab('goals')} className={`lm-chip ${tab === 'goals' ? 'is-active' : ''}`}><Target size={13} /> Personal Goals</button>
        <button type="button" onClick={() => setTab('calculators')} className={`lm-chip ${tab === 'calculators' ? 'is-active' : ''}`}><Calculator size={13} /> Calculators</button>
      </div>

      {tab === 'savings' && <SavingsPanel userId={user?.id} />}

      {tab === 'goals' && (
        <div className="space-y-4">
          <form onSubmit={add} className="lm-card flex flex-wrap gap-2">
            <input className="lm-input" style={{ flex: '1 1 200px' }} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a goal…" aria-label="Goal" />
            <input className="lm-input" style={{ flex: '1 1 140px' }} type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} aria-label="Deadline" />
            <button type="submit" disabled={!title.trim()} className="lm-btn-primary"><Plus size={15} /> Add</button>
          </form>
          {error && <p role="alert" className="text-rose-400 text-sm">{error}</p>}
          {!goals.loading && !goals.rows.length && <p className="text-zinc-500 text-sm">No goals yet.</p>}
          <div className="space-y-3">
            {[...goals.rows].sort((a, b) => (a.status === 'completed') - (b.status === 'completed')).map((g) => (
              <GoalCard key={g.id} goal={g} goals={goals} check={check} />
            ))}
          </div>
        </div>
      )}

      {tab === 'calculators' && <CalculatorsPanel />}
    </div>
  )
}
