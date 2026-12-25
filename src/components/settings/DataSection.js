'use client'

import { useState } from 'react'
import { Database } from 'lucide-react'
import { Section, Row } from './controls'
import { createClient } from '@/lib/supabase/client'
import { getLocalDateStr } from '@/lib/utils/dates'

const TABLES = ['tasks', 'goals', 'workspace_documents', 'budget_logs', 'business_expenses', 'subscriptions', 'savings_goals', 'savings_entries']

export default function DataSection({ user }) {
  const [msg, setMsg] = useState('')

  const download = async () => {
    setMsg('Exporting…')
    const out = {}
    for (const table of TABLES) {
      const rows = []
      // Supabase returns at most 1000 rows per request
      for (let from = 0; ; from += 1000) {
        const { data, error } = await createClient().from(table).select('*').eq('user_id', user.id).range(from, from + 999)
        if (error) return setMsg(`Export failed (${table}): ${error.message}`)
        rows.push(...data)
        if (data.length < 1000) break
      }
      out[table] = rows
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: `lokios-export-${getLocalDateStr()}.json` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    setMsg('Downloaded')
  }

  return (
    <Section id="data" icon={Database} color="var(--warning)" title="Data">
      <Row label="Export" hint="Goals, notes, budget, business and your old tasks in one file">
        <button type="button" className="btn btn-secondary btn-sm" onClick={download} disabled={!user}>Download JSON</button>
      </Row>
      {msg && <p className="set-hint" role="status">{msg}</p>}
    </Section>
  )
}
