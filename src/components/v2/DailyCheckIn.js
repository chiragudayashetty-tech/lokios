'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

const tables = { speaking: 'speaking_logs', sleep: 'sleep_logs', weight: 'weight_logs', journal: 'journal_entries' }
const labels = { speaking: 'Speaking', sleep: 'Sleep', weight: 'Weight', journal: 'Journal' }

function CheckInField({ kind, userId, today }) {
  const [rows, setRows] = useState([])
  const [status, setStatus] = useState('')
  const [duration, setDuration] = useState(null)
  const busy = useRef(false)
  const recordId = useRef(null)
  const input = useRef(null)
  const journalInput = useRef(null)
  const recognitionRef = useRef(null)
  const sleepHours = useRef(null)
  const sleepTimes = useRef(null)

  useEffect(() => {
    let active = true
    createClient().from(tables[kind]).select('*').eq('user_id', userId)
      .order('date', { ascending: false }).limit(60)
      .then(({ data, error }) => {
        if (!active) return
        if (error) setStatus('History unavailable')
        else setRows(data || [])
      })
    return () => { active = false }
  }, [kind, userId])

  useEffect(() => () => recognitionRef.current?.abort(), [])

  async function save(value, times = {}) {
    if (busy.current || value === '' || value == null) return
    const number = Number(value)
    if (kind === 'sleep' && !(number > 0 && number <= 24)) {
      setStatus('Enter up to 24 hours')
      return
    }
    if (kind === 'weight' && !(number >= 20 && number <= 300)) {
      setStatus('Enter 20–300 kg')
      return
    }
    if (kind === 'journal' && !value.trim()) return
    busy.current = true
    setStatus('Saving…')
    try {
      const table = createClient().from(tables[kind])
      const base = { user_id: userId, date: today }
      let query
      if (kind === 'speaking' || kind === 'journal') {
        const patch = kind === 'speaking'
          ? { notes: `[Practice: ${number} min] ${input.current?.value.trim() || ''}`.trim() }
          : { what_did_i_do: value.trim(), word_count: value.trim().split(/\s+/).length }
        query = recordId.current
          ? table.update(patch).eq('id', recordId.current).eq('user_id', userId)
          : table.insert(kind === 'speaking'
            ? { ...base, ...patch, topic: 'Quick practice', category: 'General', prep_duration_minutes: 0 }
            : { ...base, ...patch })
      } else {
        const patch = kind === 'sleep' ? { duration_minutes: Math.round(number * 60), ...times } : { weight_kg: number }
        query = table.upsert({ ...base, ...patch }, { onConflict: 'user_id,date' })
      }
      const { data, error } = await query.select().single()
      if (error) throw error
      recordId.current = data.id
      setRows(previous => [data, ...previous.filter(row => row.id !== data.id)])
      if (kind === 'speaking') setDuration(number)
      setStatus('Saved')
    } catch {
      setStatus('Save failed. Try again.')
    } finally {
      busy.current = false
    }
  }

  function dictate() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) { setStatus('Dictation is unavailable in this browser'); return }
    if (recognitionRef.current) { recognitionRef.current.stop(); return }
    const recognition = new SpeechRecognition()
    recognitionRef.current = recognition
    recognition.onresult = event => {
      const field = journalInput.current
      if (!field) return
      field.value = [field.value.trim(), event.results[0][0].transcript].filter(Boolean).join(' ')
      save(field.value)
    }
    recognition.onerror = () => setStatus('Dictation unavailable. You can still type.')
    recognition.onend = () => { recognitionRef.current = null }
    try {
      recognition.start()
      setStatus('Listening…')
    } catch {
      recognitionRef.current = null
      setStatus('Dictation could not start')
    }
  }

  const recent = rows.filter(row => {
    const days = (Date.parse(today) - Date.parse(row.date)) / 86400000
    return days >= 0 && days < 7
  })
  const hours = recent.reduce((sum, row) => sum + (Number(row.duration_minutes) || 0), 0) / 60
  const nights = recent.filter(row => Number(row.duration_minutes) > 0).length
  const practice = recent.reduce((sum, row) => sum + Number(row.notes?.match(/^\[Practice: (\d+) min\]/)?.[1] || 0), 0)
  const weight = recent.filter(row => Number(row.weight_kg) > 0)
  const trend = {
    speaking: practice ? `${practice} min across quick practice logs` : null,
    sleep: nights ? `${(hours / nights).toFixed(1)} h average across ${nights} logged nights` : null,
    weight: weight.length ? `${(weight.reduce((sum, row) => sum + Number(row.weight_kg), 0) / weight.length).toFixed(1)} kg average across ${weight.length} entries` : null,
    journal: recent.length ? `${recent.length} entries` : null,
  }[kind]
  const current = rows.find(row => row.date === today)

  return <div className="v2-checkin-field">
    <div className="v2-row"><h3>{labels[kind]}</h3><small aria-live="polite">{status}</small></div>
    {kind === 'speaking' && <>
      <div className="v2-tabs">{[1, 3, 5, 10].map(minutes => <button key={minutes} type="button" aria-pressed={duration === minutes} onClick={() => save(minutes)}>{minutes} min</button>)}</div>
      <input ref={input} aria-label="Speaking notes" placeholder="Optional notes" onBlur={() => { if (duration !== null) save(duration) }} />
      <Link href="/speaking">Practice tools</Link>
    </>}
    {kind === 'sleep' && <>
      <input ref={sleepHours} type="number" step="0.25" inputMode="decimal" aria-label="Sleep duration in hours" placeholder={current?.duration_minutes ? String(current.duration_minutes / 60) : 'Hours slept'} onBlur={event => save(event.target.value, sleepTimes.current || {})} />
      <details className="v2-chooser"><summary>Bedtime and wake time</summary>
        <form onSubmit={event => {
          event.preventDefault()
          const values = new FormData(event.currentTarget)
          const bed = new Date(values.get('bedtime'))
          const wake = new Date(values.get('wake'))
          const hours = (wake - bed) / 3600000
          if (!(hours > 0 && hours <= 24)) { setStatus('Check bedtime and wake time'); return }
          sleepTimes.current = { bedtime: bed.toISOString(), wake_time: wake.toISOString() }
          sleepHours.current.value = String(Math.round(hours * 100) / 100)
          save(hours, sleepTimes.current)
        }}>
          <label>Bedtime <input name="bedtime" type="datetime-local" required /></label>
          <label>Wake time <input name="wake" type="datetime-local" required /></label>
          <button className="v2-link-button">Save times</button>
        </form>
      </details>
    </>}
    {kind === 'weight' && <><input type="number" step="0.1" inputMode="decimal" aria-label="Weight in kg" placeholder={current?.weight_kg ? String(current.weight_kg) : 'kg'} onBlur={event => save(event.target.value)} /><Link href="/today/classic">Weight history</Link></>}
    {kind === 'journal' && <><textarea ref={journalInput} aria-label="Quick journal" rows={2} placeholder="A thought from today…" onBlur={event => save(event.target.value)} /><div className="v2-row"><button type="button" className="v2-link-button" onClick={dictate} title="Use your browser’s speech recognition">Dictate</button><Link href="/journal">Full journal</Link></div></>}
    {trend && <small className="v2-checkin-trend">Last 7 days · {trend}</small>}
  </div>
}

export default function DailyCheckIn({ userId, today }) {
  const [open, setOpen] = useState(false)
  if (!userId) return null
  return <details className="v2-section v2-details" onToggle={event => event.currentTarget.open && setOpen(true)}>
    <summary>Daily check-in <small>Optional</small></summary>
    {open && <div className="v2-checkin-grid">{Object.keys(tables).map(kind => <CheckInField key={`${userId}-${today}-${kind}`} kind={kind} userId={userId} today={today} />)}</div>}
  </details>
}
