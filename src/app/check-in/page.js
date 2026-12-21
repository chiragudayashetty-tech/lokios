'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Activity, Scale, Moon, Smartphone, ChevronLeft, ChevronRight, Check } from 'lucide-react'
import AppShell from '@/components/layout/AppShell'
import { useOSSlice } from '@/lib/context/OSContext'
import { getLocalDateStr } from '@/lib/utils/dates'
import { hapticSuccess } from '@/lib/utils/celebrate'
import { pullDailyCheckinsRemote, upsertDailyCheckinRemote } from '@/lib/utils/focusSync'

const storageKey = (uid) => `lokios_daily_track_${uid}`

const loadEntries = (uid) => {
  if (typeof window === 'undefined' || !uid) return {}
  try {
    const raw = localStorage.getItem(storageKey(uid))
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

const saveEntries = (uid, map) => {
  if (typeof window === 'undefined' || !uid) return
  try {
    localStorage.setItem(storageKey(uid), JSON.stringify(map))
  } catch {}
}

function shiftDate(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + delta)
  return getLocalDateStr(dt)
}

function formatDateLabel(dateStr, today) {
  if (dateStr === today) return 'Today'
  if (dateStr === shiftDate(today, -1)) return 'Yesterday'
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

function fmtMins(mins) {
  const n = Math.max(0, Math.round(Number(mins) || 0))
  if (n === 0) return '0m'
  const h = Math.floor(n / 60)
  const m = n % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

export default function DailyTrackPage() {
  const { user } = useOSSlice('auth')
  const [today, setToday] = useState(() => getLocalDateStr())
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateStr())
  const [entries, setEntries] = useState({})
  const [weight, setWeight] = useState('')
  const [sleep, setSleep] = useState('')
  const [socialMin, setSocialMin] = useState('')
  const [otherMin, setOtherMin] = useState('')
  const [savedFlash, setSavedFlash] = useState(false)
  const flashTimer = useRef(null)

  // Keep today fresh across midnight
  useEffect(() => {
    const t = setInterval(() => {
      const next = getLocalDateStr()
      setToday((prev) => {
        if (prev !== next) setSelectedDate((sel) => (sel === prev ? next : sel))
        return next
      })
    }, 60000)
    return () => {
      clearInterval(t)
      if (flashTimer.current) clearTimeout(flashTimer.current)
    }
  }, [])

  // Load saved tracking map once user is ready (local instant + Supabase merge)
  useEffect(() => {
    if (!user?.id) return
    const loaded = loadEntries(user.id)
    setEntries(loaded)
    let cancelled = false
    pullDailyCheckinsRemote(user.id).then((remote) => {
      if (cancelled || !remote) return
      const merged = { ...loaded, ...remote }
      setEntries(merged)
      saveEntries(user.id, merged)
    })
    return () => { cancelled = true }
  }, [user?.id])

  // Sync form inputs whenever selected date or loaded entries change
  useEffect(() => {
    const e = entries[selectedDate] || {}
    setWeight(e.weight != null && e.weight !== '' ? String(e.weight) : '')
    setSleep(e.sleep != null && e.sleep !== '' ? String(e.sleep) : '')
    setSocialMin(e.socialMin != null && e.socialMin !== '' ? String(e.socialMin) : '')
    setOtherMin(e.otherMin != null && e.otherMin !== '' ? String(e.otherMin) : '')
    setSavedFlash(false)
  }, [selectedDate, entries])

  const handleSave = (ev) => {
    ev.preventDefault()
    if (!user?.id) return
    const nextEntry = {
      weight: weight === '' ? null : Number(weight),
      sleep: sleep === '' ? null : Number(sleep),
      socialMin: socialMin === '' ? null : Math.max(0, Math.round(Number(socialMin))),
      otherMin: otherMin === '' ? null : Math.max(0, Math.round(Number(otherMin))),
      updatedAt: new Date().toISOString(),
    }
    const nextMap = { ...entries, [selectedDate]: nextEntry }
    setEntries(nextMap)
    saveEntries(user.id, nextMap)
    upsertDailyCheckinRemote(user.id, selectedDate, nextEntry)
    hapticSuccess()
    setSavedFlash(true)
    if (flashTimer.current) clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setSavedFlash(false), 1800)
  }

  const totalScreen = (Number(socialMin) || 0) + (Number(otherMin) || 0)

  // Last 7 days list + simple averages (excluding blank screen-time days)
  const history = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const date = shiftDate(today, -i)
      return { date, ...(entries[date] || {}) }
    })
  }, [entries, today])

  const averages = useMemo(() => {
    const avg = (arr) => {
      const valid = arr.filter((v) => v != null && !Number.isNaN(Number(v)))
      if (!valid.length) return null
      return valid.reduce((a, b) => a + Number(b), 0) / valid.length
    }
    const screenDays = history.filter((h) => h.socialMin != null || h.otherMin != null)
    return {
      weight: avg(history.map((h) => h.weight)),
      sleep: avg(history.map((h) => h.sleep)),
      socialMin: avg(screenDays.map((h) => h.socialMin ?? 0)),
      otherMin: avg(screenDays.map((h) => h.otherMin ?? 0)),
    }
  }, [history])

  const hasAnyValue = weight !== '' || sleep !== '' || socialMin !== '' || otherMin !== ''

  return (
    <AppShell>
      <div className="page-container" style={{ maxWidth: 640 }}>
        <header className="flex items-end justify-between gap-3 mb-5">
          <div>
            <h1 className="page-title flex items-center gap-2.5">
              <Activity className="text-amber" size={24} /> Track
            </h1>
            <p className="page-subtitle">
              Weight, sleep &amp; screen time. Simple tracking only — no XP.
            </p>
          </div>

          {/* Date switcher */}
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-white/[0.05] border border-white/[0.1] shrink-0">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDate(d, -1))}
              className="opal-tap w-8 h-8 rounded-xl flex items-center justify-center text-slate-300 hover:bg-white/[0.08]"
              aria-label="Previous day"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-2 text-xs font-semibold text-white whitespace-nowrap">
              {formatDateLabel(selectedDate, today)}
            </span>
            <button
              type="button"
              disabled={selectedDate >= today}
              onClick={() => setSelectedDate((d) => shiftDate(d, 1))}
              className="opal-tap w-8 h-8 rounded-xl flex items-center justify-center text-slate-300 hover:bg-white/[0.08] disabled:opacity-30"
              aria-label="Next day"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </header>

        {/* Tiny 7-day average pills */}
        <div className="grid grid-cols-3 gap-2 mb-4">
          <div className="opal-3d-card px-3 py-2.5 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">7d Weight</div>
            <div className="font-mono font-bold text-sm text-white mt-0.5">
              {averages.weight != null ? `${averages.weight.toFixed(1)} kg` : '—'}
            </div>
          </div>
          <div className="opal-3d-card px-3 py-2.5 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">7d Sleep</div>
            <div className="font-mono font-bold text-sm text-white mt-0.5">
              {averages.sleep != null ? `${averages.sleep.toFixed(1)} h` : '—'}
            </div>
          </div>
          <div className="opal-3d-card px-3 py-2.5 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">7d Screen</div>
            <div className="font-mono font-bold text-sm text-white mt-0.5">
              {averages.socialMin != null || averages.otherMin != null
                ? fmtMins((averages.socialMin || 0) + (averages.otherMin || 0))
                : '—'}
            </div>
          </div>
        </div>

        {/* Tiny entry card */}
        <motion.form
          onSubmit={handleSave}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="opal-3d-card p-4 sm:p-5 flex flex-col gap-4 mb-5"
        >
          {/* Weight */}
          <label className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <span className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-300">
                <Scale size={17} />
              </span>
              Weight (kg)
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min="20"
              max="300"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="e.g. 72.4"
              className="w-28 text-right rounded-2xl bg-white/[0.06] border border-white/[0.12] px-3 py-2.5 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
            />
          </label>

          {/* Sleep */}
          <label className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <span className="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center text-violet-300">
                <Moon size={17} />
              </span>
              Sleep (hours)
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="0.25"
              min="0"
              max="24"
              value={sleep}
              onChange={(e) => setSleep(e.target.value)}
              placeholder="e.g. 7.5"
              className="w-28 text-right rounded-2xl bg-white/[0.06] border border-white/[0.12] px-3 py-2.5 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400/60"
            />
          </label>

          {/* Screen time (Social Media + Other only) */}
          <div className="pt-3 border-t border-white/[0.08] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2.5 text-sm font-semibold text-white">
                <span className="w-9 h-9 rounded-xl bg-amber/15 border border-amber/30 flex items-center justify-center text-amber">
                  <Smartphone size={17} />
                </span>
                Screen time
              </span>
              <span className="text-xs font-mono font-bold text-slate-300">
                Total: <b className="text-white">{fmtMins(totalScreen)}</b>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="flex items-center justify-between text-[11px] font-medium text-slate-300 px-1">
                  <span>Social media</span>
                  <span className="font-mono text-slate-400">{fmtMins(socialMin)}</span>
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="960"
                  value={socialMin}
                  onChange={(e) => setSocialMin(e.target.value)}
                  placeholder="min"
                  className="w-full rounded-2xl bg-white/[0.06] border border-white/[0.12] px-3 py-2.5 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-amber/60"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="flex items-center justify-between text-[11px] font-medium text-slate-300 px-1">
                  <span>Other activity</span>
                  <span className="font-mono text-slate-400">{fmtMins(otherMin)}</span>
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="960"
                  value={otherMin}
                  onChange={(e) => setOtherMin(e.target.value)}
                  placeholder="min"
                  className="w-full rounded-2xl bg-white/[0.06] border border-white/[0.12] px-3 py-2.5 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-amber/60"
                />
              </label>
            </div>
          </div>

          <button type="submit" disabled={!hasAnyValue} className="opal-3d-btn w-full">
            {savedFlash ? (
              <>
                <Check size={16} strokeWidth={3} /> Saved
              </>
            ) : (
              `Save ${formatDateLabel(selectedDate, today)}`
            )}
          </button>
        </motion.form>

        {/* Compact 7-day history */}
        <section className="opal-3d-card p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3">
            Last 7 days
          </div>
          <div className="flex flex-col divide-y divide-white/[0.06]">
            {history.map((row) => {
              const total = (Number(row.socialMin) || 0) + (Number(row.otherMin) || 0)
              const active = row.date === selectedDate
              return (
                <button
                  key={row.date}
                  type="button"
                  onClick={() => setSelectedDate(row.date)}
                  className={`opal-tap py-2.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs ${
                    active ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <span className={`font-semibold w-24 shrink-0 ${active ? 'text-white' : 'text-slate-300'}`}>
                    {formatDateLabel(row.date, today)}
                  </span>
                  <span className="font-mono text-sky-300 w-16 text-right">
                    {row.weight != null ? `${row.weight} kg` : '—'}
                  </span>
                  <span className="font-mono text-violet-300 w-12 text-right">
                    {row.sleep != null ? `${row.sleep}h` : '—'}
                  </span>
                  <span className="font-mono text-slate-300 flex-1 text-right">
                    {row.socialMin != null || row.otherMin != null ? (
                      <>
                        <span className="text-amber">{fmtMins(row.socialMin)}</span>
                        <span className="text-slate-500"> + </span>
                        <span>{fmtMins(row.otherMin)}</span>
                        <span className="hidden sm:inline text-slate-500"> ({fmtMins(total)})</span>
                      </>
                    ) : (
                      <span className="text-slate-600">—</span>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </AppShell>
  )
}
