// User-tunable rules, budgets, and UI customization.
// Cached in localStorage (instant, offline-ready) and synced to profiles.settings (jsonb).

import { createClient } from '@/lib/supabase/client'

export const ACCENT_THEMES = [
  { id: 'emerald', label: 'Emerald', primary: '#22c55e', soft: '#86efac', muted: '#10b981', glow: 'rgba(34, 197, 94, 0.22)' },
  { id: 'gold', label: 'Warm Gold', primary: '#eab308', soft: '#fde047', muted: '#d97706', glow: 'rgba(234, 179, 8, 0.22)' },
  { id: 'cyan', label: 'Electric Cyan', primary: '#06b6d4', soft: '#67e8f9', muted: '#0891b2', glow: 'rgba(6, 182, 212, 0.22)' },
  { id: 'coral', label: 'Coral Flame', primary: '#f97316', soft: '#fdba74', muted: '#ea580c', glow: 'rgba(249, 115, 22, 0.22)' },
  { id: 'sky', label: 'Ice Sky', primary: '#38bdf8', soft: '#bae6fd', muted: '#0284c7', glow: 'rgba(56, 189, 248, 0.22)' },
  { id: 'rose', label: 'Crimson Rose', primary: '#f43f5e', soft: '#fda4af', muted: '#e11d48', glow: 'rgba(244, 63, 94, 0.22)' },
]

export const SURFACE_STYLES = [
  { id: 'oled', label: 'Pure OLED', bg: '#000000', card: '#0d0e0f', card2: '#141618', border: 'rgba(255,255,255,0.08)' },
  { id: 'carbon', label: 'Soft Carbon', bg: '#090b0c', card: '#121517', card2: '#191d20', border: 'rgba(255,255,255,0.10)' },
  { id: 'glass', label: 'Midnight Glass', bg: '#07090b', card: 'rgba(20, 24, 27, 0.72)', card2: 'rgba(30, 35, 39, 0.8)', border: 'rgba(255,255,255,0.12)' },
]

export const DEFAULT_WIDGETS = {
  weekRings: true,
  paceBar: true,
  insights: true,
  accountsStrip: true,
  categoryMini: true,
  upcomingBills: true,
  businessMini: false,
}

export const DEFAULT_SETTINGS = {
  dailyBudget: 1000,         // ₹ daily allowance
  monthlyBudget: 30000,      // ₹ overall monthly spending budget
  monthlyBills: 10000,       // ₹ monthly bills & subscriptions limit
  monthlyIncomeTarget: 0,    // ₹ optional expected monthly income
  currency: '₹',
  accentTheme: 'emerald',    // emerald | gold | cyan | coral | sky | rose
  surfaceStyle: 'oled',      // oled | carbon | glass
  density: 'cozy',           // cozy | compact
  dashboardWidgets: DEFAULT_WIDGETS,
}

const KEY = 'lokios_settings'
const listeners = new Set()

function normalizeSettings(raw) {
  const out = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {}
  for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
    if (k === 'dashboardWidgets') {
      const w = out.dashboardWidgets && typeof out.dashboardWidgets === 'object' ? out.dashboardWidgets : {}
      const merged = {}
      for (const [wk, wv] of Object.entries(DEFAULT_WIDGETS)) {
        merged[wk] = typeof w[wk] === 'boolean' ? w[wk] : wv
      }
      out.dashboardWidgets = merged
      continue
    }
    const v = typeof def === 'number' && String(out[k] ?? '').trim() !== '' ? Number(out[k]) : out[k]
    out[k] = typeof v === typeof def && (typeof v !== 'number' || Number.isFinite(v)) ? v : def
  }
  return out
}

export function getAccentTheme(id) {
  return ACCENT_THEMES.find((t) => t.id === id) || ACCENT_THEMES[0]
}

export function getSurfaceStyle(id) {
  return SURFACE_STYLES.find((s) => s.id === id) || SURFACE_STYLES[0]
}

export function applyVisualSettings(settings) {
  if (typeof document === 'undefined') return
  const accent = getAccentTheme(settings?.accentTheme)
  const surface = getSurfaceStyle(settings?.surfaceStyle)
  const root = document.documentElement
  root.dataset.accent = accent.id
  root.dataset.surface = surface.id
  root.dataset.density = settings?.density === 'compact' ? 'compact' : 'cozy'
  root.style.setProperty('--lm-accent', accent.primary)
  root.style.setProperty('--lm-accent-soft', accent.soft)
  root.style.setProperty('--lm-accent-muted', accent.muted)
  root.style.setProperty('--lm-accent-glow', accent.glow)
  root.style.setProperty('--lm-bg', surface.bg)
  root.style.setProperty('--lm-card', surface.card)
  root.style.setProperty('--lm-card-2', surface.card2)
  root.style.setProperty('--lm-border', surface.border)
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
      localStorage.setItem(`lokios_daily_budget_limit_${userId}`, String(settings.dailyBudget))
      localStorage.setItem(`lokios_monthly_bills_budget_${userId}`, String(settings.monthlyBills))
    }
  } catch {}
  applyVisualSettings(settings)
  listeners.forEach((fn) => fn(settings))
}

export async function saveSettings(patch, userId) {
  const cur = getSettings()
  const next = normalizeSettings({
    ...cur,
    ...patch,
    dashboardWidgets: patch.dashboardWidgets ? { ...cur.dashboardWidgets, ...patch.dashboardWidgets } : cur.dashboardWidgets,
  })
  writeLocal(next, userId)
  if (userId) {
    const { error } = await createClient().from('profiles').update({ settings: next }).eq('id', userId)
    if (error) return { synced: false, error }
  }
  return { synced: !!userId }
}

export function hydrateSettingsFromProfile(profile, userId) {
  if (!profile?.settings || typeof profile.settings !== 'object') return
  const merged = normalizeSettings(profile.settings)
  if (JSON.stringify(merged) !== JSON.stringify(getSettings())) {
    writeLocal(merged, userId)
  } else {
    applyVisualSettings(merged)
  }
}

export function onSettingsChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
