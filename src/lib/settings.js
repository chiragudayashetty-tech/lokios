// User-tunable rules and preferences. Cached in localStorage (instant, works
// offline) and synced to profiles.settings (jsonb) so every device matches.
// See supabase/migrations/20261005_profile_settings.sql.

import { createClient } from '@/lib/supabase/client'

export const DEFAULT_SETTINGS = {
  dailyBudget: 1000,    // ₹ daily allowance
  monthlyBills: 10000,  // ₹ monthly bills & subscriptions limit
  currency: '₹',
}

const KEY = 'lokios_settings'
const listeners = new Set()

/** Defaults filled in for anything missing or of the wrong type. Other stored keys are kept, never erased. */
function normalizeSettings(raw) {
  const out = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {}
  for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
    const v = typeof def === 'number' && String(out[k] ?? '').trim() !== '' ? Number(out[k]) : out[k]
    out[k] = typeof v === typeof def && (typeof v !== 'number' || Number.isFinite(v)) ? v : def
  }
  return out
}

// Server side (Claude connector): the owner's profile settings, loaded per call
let serverSettings = null
export function setServerSettings(raw) { serverSettings = raw ? normalizeSettings(raw) : null }

export function getSettings() {
  if (typeof window === 'undefined') return serverSettings ? { ...serverSettings } : { ...DEFAULT_SETTINGS }
  try {
    return normalizeSettings(JSON.parse(localStorage.getItem(KEY) || '{}'))
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

function writeLocal(settings, userId) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings))
    if (userId) {
      // Budget pages read these keys directly
      localStorage.setItem(`lokios_daily_budget_limit_${userId}`, String(settings.dailyBudget))
      localStorage.setItem(`lokios_monthly_bills_budget_${userId}`, String(settings.monthlyBills))
    }
  } catch {}
  listeners.forEach(fn => fn(settings))
}

/** Save a partial update locally and to the profile (ignored if the column doesn't exist yet). */
export async function saveSettings(patch, userId) {
  const next = { ...getSettings(), ...patch }
  writeLocal(next, userId)
  if (userId) {
    const { error } = await createClient().from('profiles').update({ settings: next }).eq('id', userId)
    if (error) return { synced: false, error }
  }
  return { synced: !!userId }
}

/** Adopt settings stored on the profile (called after login / profile fetch). */
export function hydrateSettingsFromProfile(profile, userId) {
  if (!profile?.settings || typeof profile.settings !== 'object') return
  const merged = normalizeSettings(profile.settings)
  if (JSON.stringify(merged) !== JSON.stringify(getSettings())) writeLocal(merged, userId)
}

export function onSettingsChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
