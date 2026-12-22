// ── Loki OS War Room Persistent Battle Sync Engine ───────────────────────────

import { createClient } from '@/lib/supabase/client'
import { getLocalDateStr } from '@/lib/utils/dates'

/**
 * Persistently updates War Room battle HP in Supabase whenever a habit status changes.
 * - Completed: -15 HP (deal damage to threat pool)
 * - Failed: +20 HP (threat level increases)
 * - Unmarked/Cleared: Reverts previous delta
 */
export async function syncWarRoomHabitChange(userId, habitId, habitTitle, oldStatus, newStatus) {
  if (typeof window === 'undefined' || !userId || !habitId) return null
  if (oldStatus === newStatus) return null

  try {
    const supabase = createClient()
    const { data: bpRow, error: fetchErr } = await supabase
      .from('user_blueprints')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle()

    if (fetchErr || !bpRow || !bpRow.battles || !Array.isArray(bpRow.battles)) return null

    let updated = false
    const battles = bpRow.battles.map(b => {
      const hasExplicitLinks = b.linked_habits && Array.isArray(b.linked_habits) && b.linked_habits.length > 0
      const isLinked = hasExplicitLinks ? b.linked_habits.includes(habitId) : true
      if (!isLinked) return b

      const currentHp = b.hp !== undefined ? b.hp : 50
      let delta = 0
      const actions = []

      // Calculate Net Delta between oldStatus and newStatus
      if (oldStatus === 'completed') delta += 15 // Revert previous -15
      if (oldStatus === 'failed') delta -= 20   // Revert previous +20

      if (newStatus === 'completed') {
        delta -= 15
        actions.push(`Completed routine "${habitTitle}" (-15 HP to threat)`)
      } else if (newStatus === 'failed') {
        delta += 20
        actions.push(`Failed routine "${habitTitle}" (+20 HP to threat)`)
      } else if (oldStatus === 'completed') {
        actions.push(`Cleared completion of "${habitTitle}" (+15 HP reverted)`)
      } else if (oldStatus === 'failed') {
        actions.push(`Cleared failure of "${habitTitle}" (-20 HP reverted)`)
      }

      if (delta === 0) return b

      const newHp = Math.max(0, Math.min(100, currentHp + delta))
      updated = true

      const logs = b.combat_logs || []
      actions.forEach(act => {
        logs.unshift({
          date: getLocalDateStr(new Date()),
          action: act,
          hpChange: delta
        })
      })

      return {
        ...b,
        hp: newHp,
        status: newHp === 0 ? 'defeated' : 'active',
        combat_logs: logs.slice(0, 30) // Keep latest 30 logs
      }
    })

    if (updated) {
      const { error: saveErr } = await supabase
        .from('user_blueprints')
        .update({ battles })
        .eq('id', bpRow.id)

      if (saveErr) console.error('Error saving updated War Room battles:', saveErr)

      // Dispatch global window event for instant UI update across components
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('lokios_battles_updated', { detail: battles }))
      }

      return battles
    }
  } catch (e) {
    console.error('Failed to sync War Room battle for habit change:', e)
  }
  return null
}
