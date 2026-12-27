'use client'

import { useState } from 'react'
import { Database, Download, Upload } from 'lucide-react'
import { Section, Row } from './controls'
import { createClient } from '@/lib/supabase/client'
import { getLocalDateStr } from '@/lib/utils/dates'
import { exportRowsToCsv, bulkInsertBudgetExpenses } from '@/lib/utils/budget'

const TABLES = ['goals', 'budget_logs', 'business_expenses', 'subscriptions', 'savings_goals', 'savings_entries', 'accounts', 'category_budgets', 'custom_categories', 'split_bills', 'split_participants']

export default function DataSection({ user }) {
  const [msg, setMsg] = useState('')

  const downloadJson = async () => {
    setMsg('Exporting backup…')
    const out = {}
    for (const table of TABLES) {
      const rows = []
      for (let from = 0; ; from += 1000) {
        const { data, error } = await createClient().from(table).select('*').eq('user_id', user.id).range(from, from + 999)
        if (error) { setMsg(`Export failed (${table}): ${error.message}`); return }
        rows.push(...(data || []))
        if (!data || data.length < 1000) break
      }
      out[table] = rows
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: `lokios-backup-${getLocalDateStr()}.json` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    setMsg('JSON backup downloaded.')
  }

  const downloadCsv = async (kind) => {
    setMsg(`Preparing ${kind} CSV…`)
    const sb = createClient()
    if (kind === 'personal') {
      const { data } = await sb.from('budget_logs').select('*').eq('user_id', user.id).order('date', { ascending: false })
      exportRowsToCsv(`lokios-personal-${getLocalDateStr()}.csv`, data || [], [
        { label: 'date', key: 'date' }, { label: 'tx_type', key: 'tx_type' }, { label: 'amount', key: 'amount' },
        { label: 'category', key: 'category' }, { label: 'merchant', key: 'merchant' },
        { label: 'description', key: 'description' }, { label: 'payment_mode', key: 'payment_mode' },
        { label: 'exclude_daily', key: 'exclude_daily' }, { label: 'source', key: 'source' },
      ])
    } else if (kind === 'business') {
      const { data } = await sb.from('business_expenses').select('*').eq('user_id', user.id).order('date', { ascending: false })
      exportRowsToCsv(`lokios-business-${getLocalDateStr()}.csv`, data || [], [
        { label: 'date', key: 'date' }, { label: 'amount', key: 'amount' }, { label: 'category', key: 'category' },
        { label: 'vendor', key: 'vendor' }, { label: 'description', key: 'description' }, { label: 'payment_mode', key: 'payment_mode' },
      ])
    } else {
      const { data } = await sb.from('subscriptions').select('*').eq('user_id', user.id).order('next_charge_date', { ascending: true })
      exportRowsToCsv(`lokios-subscriptions-${getLocalDateStr()}.csv`, data || [], [
        { label: 'name', key: 'name' }, { label: 'amount', key: 'amount' }, { label: 'cycle', key: 'cycle' },
        { label: 'scope', key: 'scope' }, { label: 'next_charge_date', key: 'next_charge_date' }, { label: 'active', key: 'active' },
      ])
    }
    setMsg(`Downloaded ${kind} CSV.`)
  }

  const restoreJson = (e) => {
    const file = e.target.files?.[0]
    if (!file || !user?.id) return
    const reader = new FileReader()
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'))
        if (Array.isArray(parsed.budget_logs) && parsed.budget_logs.length > 0) {
          const res = await bulkInsertBudgetExpenses(user.id, parsed.budget_logs)
          setMsg(`Restored ${res.inserted} budget logs (${res.skipped} duplicates/skipped).`)
          window.dispatchEvent(new CustomEvent('lokios:money-changed'))
        } else {
          setMsg('Backup file loaded — no new budget_logs found.')
        }
      } catch {
        setMsg('Invalid JSON backup file.')
      }
    }
    reader.readAsText(file)
  }

  return (
    <Section id="data" icon={Database} color="var(--lm-accent)" title="Export, Backup & Restore">
      <Row label="CSV Exports" hint="Open directly in Excel or Google Sheets">
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="lm-btn-ghost text-xs py-1.5 px-3" onClick={() => downloadCsv('personal')} disabled={!user}><Download size={13} /> Personal</button>
          <button type="button" className="lm-btn-ghost text-xs py-1.5 px-3" onClick={() => downloadCsv('business')} disabled={!user}><Download size={13} /> Business</button>
          <button type="button" className="lm-btn-ghost text-xs py-1.5 px-3" onClick={() => downloadCsv('subs')} disabled={!user}><Download size={13} /> Subs</button>
        </div>
      </Row>
      <Row label="Full Backup" hint="All tables in one JSON file">
        <button type="button" className="lm-btn-ghost text-xs py-1.5 px-3" onClick={downloadJson} disabled={!user}>Download JSON</button>
      </Row>
      <Row label="Restore Backup" hint="Safely imports without creating duplicates">
        <label className="lm-btn-ghost text-xs py-1.5 px-3 cursor-pointer">
          <Upload size={13} /> Restore JSON
          <input type="file" accept=".json" className="hidden" onChange={restoreJson} />
        </label>
      </Row>
      {msg && <p className="set-hint" role="status">{msg}</p>}
    </Section>
  )
}
