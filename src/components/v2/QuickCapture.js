'use client'
import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { useOSSlice } from '@/lib/context/OSContext'
import { addBudgetExpense } from '@/lib/utils/budget'
import { addBusinessExpense } from '@/lib/utils/businessExpenses'

export default function QuickCapture() {
  const { user } = useOSSlice('auth')
  const { addTask } = useOSSlice('tasks')
  const { addItem } = useOSSlice('brainDump')
  const [open, setOpen] = useState(false)
  const [type, setType] = useState('task')
  const [value, setValue] = useState('')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(e) {
    e.preventDefault()
    if (!value.trim() || busy) return
    if ((type === 'expense' || type === 'business') && !(Number(amount) > 0)) { setError('Enter an amount greater than zero.'); return }
    setBusy(true); setError('')
    try {
      let result
      if (type === 'task') result = await addTask({ title: value.trim(), type: 'custom', status: 'pending', difficulty: 'MEDIUM' })
      else if (type === 'note' || type === 'idea') result = await addItem(value.trim(), type)
      else if (type === 'business') result = await addBusinessExpense(user.id, { description: value.trim(), amount: Number(amount), category: 'other' })
      else result = await addBudgetExpense(user.id, { description: value.trim(), amount: Number(amount), category: 'other' })
      if (!result || result.error) throw new Error(result?.error?.message || result?.error || 'Could not save. Please try again.')
      setValue(''); setAmount(''); setOpen(false)
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <>
    <button className="v2-capture-fab" type="button" onClick={() => setOpen(true)} aria-label="Quick add"><Plus size={23} /> <span>Quick add</span></button>
    {open && <div className="v2-modal-backdrop" onClick={() => setOpen(false)}><form className="v2-capture" onClick={e => e.stopPropagation()} onSubmit={save}>
      <div className="v2-row"><h2>Quick add</h2><button type="button" className="v2-icon" onClick={() => setOpen(false)} aria-label="Close"><X size={20}/></button></div>
      <div className="v2-tabs" role="group" aria-label="Capture type">{['task','note','idea','expense','business'].map(t => <button type="button" key={t} aria-pressed={type === t} onClick={() => setType(t)}>{t}</button>)}</div>
      <label>{(type === 'expense' || type === 'business') ? 'Description' : type === 'task' ? 'Task' : 'Note'}<input autoFocus value={value} onChange={e => setValue(e.target.value)} placeholder={type === 'task' ? 'What needs doing?' : 'Write it down…'} /></label>
      {(type === 'expense' || type === 'business') && <label>Amount<input type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></label>}
      {error && <p role="alert">{error}</p>}<button className="v2-primary" disabled={busy || !value.trim()}>{busy ? 'Saving…' : 'Save'}</button>
    </form></div>}
  </>
}
