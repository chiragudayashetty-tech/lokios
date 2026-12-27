// User-tunable rules, budgets, and UI customization.
// Cached in localStorage (instant, offline-ready) and synced to profiles.settings (jsonb).

import { createClient } from '@/lib/supabase/client'

export const ACCENT_THEMES = [
  { id: 'emerald', label: 'Mint Emerald', primary: '#34d399', soft: '#6ee7b7', muted: '#10b981', glow: 'rgba(52, 211, 153, 0.24)' },
  { id: 'sky', label: 'Electric Blue', primary: '#38bdf8', soft: '#7dd3fc', muted: '#0284c7', glow: 'rgba(56, 189, 248, 0.24)' },
  { id: 'gold', label: 'Amber Gold', primary: '#fbbf24', soft: '#fde68a', muted: '#d97706', glow: 'rgba(251, 191, 36, 0.24)' },
  { id: 'cyan', label: 'Aqua Cyan', primary: '#22d3ee', soft: '#67e8f9', muted: '#0891b2', glow: 'rgba(34, 211, 238, 0.24)' },
  { id: 'coral', label: 'Sunset Coral', primary: '#fb923c', soft: '#fdba74', muted: '#ea580c', glow: 'rgba(251, 146, 60, 0.24)' },
  { id: 'rose', label: 'Berry Rose', primary: '#fb7185', soft: '#fda4af', muted: '#e11d48', glow: 'rgba(251, 113, 133, 0.24)' },
]

export const SURFACE_STYLES = [
  { id: 'obsidian', label: 'Midnight Navy', bg: '#05070b', card: '#0e131b', card2: '#161d28', border: 'rgba(226,232,240,0.09)' },
  { id: 'oled', label: 'Pure OLED', bg: '#000000', card: '#0b0d12', card2: '#131720', border: 'rgba(226,232,240,0.09)' },
  { id: 'glass', label: 'Aurora Glass', bg: '#070b14', card: 'rgba(15, 23, 42, 0.72)', card2: 'rgba(30, 41, 59, 0.78)', border: 'rgba(226,232,240,0.14)' },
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
  accentTheme: 'emerald',    // emerald | sky | gold | cyan | coral | rose
  surfaceStyle: 'obsidian',  // obsidian | oled | glass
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
