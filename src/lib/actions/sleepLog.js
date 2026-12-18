import { createClient } from '@/lib/supabase/client'
import { isMissingSchema } from '@/lib/utils/schema'
import { sleepScore } from '@/lib/utils/sleep'

/** logs = the user's recent sleep logs (any order). Returns { data, sleepXp } or { error, missing }. */
export async function saveSleepAction({ userId, date, bedtime, wake_time, quality, logs = [] }) {
  const history = logs.filter((l) => l.date < date).sort((a, b) => b.date.localeCompare(a.date))
  const { minutes, score } = sleepScore({ bedtime, wake_time, quality }, history)
  const row = { user_id: userId, date, bedtime, wake_time, quality: Number(quality), duration_minutes: minutes, score }
  const { data, error } = await createClient().from('sleep_logs').upsert(row, { onConflict: 'user_id,date' }).select().single()
  if (error) return { error, missing: isMissingSchema(error) }
  return { data, sleepXp: null }
}
