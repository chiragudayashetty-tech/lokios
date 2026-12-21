'use client'

import { createClient } from '@/lib/supabase/client'

// Best-effort Supabase sync helpers.
// They silently no-op if the migration tables haven't been created yet,
// so localStorage remains fast and zero-error offline.

const isMissingTable = (err) =>
  !err ? false : ['42P01', 'PGRST205'].includes(err.code) || /does not exist|schema cache/i.test(err.message || '')

export async function pushFocusState(userId, patch) {
  if (!userId || !patch) return false
  try {
    const sb = createClient()
    const { error } = await sb.from('focus_state').upsert(
      { user_id: userId, ...patch, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' }
    )
    if (error && !isMissingTable(error)) console.warn('focus_state push warning:', error.message)
    return !error
  } catch {
    return false
  }
}

export async function pullFocusState(userId) {
  if (!userId) return null
  try {
    const sb = createClient()
    const { data, error } = await sb
      .from('focus_state')
      .select('habit_prog, task_meta, feature_vault, updated_at')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) {
      if (!isMissingTable(error)) console.warn('focus_state pull warning:', error.message)
      return null
    }
    return data || null
  } catch {
    return null
  }
}

export async function upsertTopicNoteRemote(userId, note) {
  if (!userId || !note?.id) return false
  try {
    const sb = createClient()
    const { error } = await sb.from('topic_notes').upsert(
      {
        id: note.id,
        user_id: userId,
        topic: note.topic || 'General',
        title: note.title || '',
        body: note.body || '',
        updated_at: note.updatedAt || new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    if (error && !isMissingTable(error)) console.warn('topic_notes upsert warning:', error.message)
    return !error
  } catch {
    return false
  }
}

export async function deleteTopicNoteRemote(userId, noteId) {
  if (!userId || !noteId) return false
  try {
    const sb = createClient()
    const { error } = await sb.from('topic_notes').delete().eq('user_id', userId).eq('id', noteId)
    if (error && !isMissingTable(error)) console.warn('topic_notes delete warning:', error.message)
    return !error
  } catch {
    return false
  }
}

export async function pullTopicNotesRemote(userId) {
  if (!userId) return null
  try {
    const sb = createClient()
    const { data, error } = await sb
      .from('topic_notes')
      .select('id, topic, title, body, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(200)
    if (error) {
      if (!isMissingTable(error)) console.warn('topic_notes pull warning:', error.message)
      return null
    }
    return (data || []).map((r) => ({
      id: r.id,
      topic: r.topic,
      title: r.title,
      body: r.body,
      updatedAt: r.updated_at,
    }))
  } catch {
    return null
  }
}

export async function upsertDailyCheckinRemote(userId, date, entry) {
  if (!userId || !date || !entry) return false
  try {
    const sb = createClient()
    const { error } = await sb.from('daily_checkins').upsert(
      {
        user_id: userId,
        date,
        weight: entry.weight ?? null,
        sleep: entry.sleep ?? null,
        social_min: entry.socialMin ?? null,
        other_min: entry.otherMin ?? null,
        updated_at: entry.updatedAt || new Date().toISOString(),
      },
      { onConflict: 'user_id,date' }
    )
    if (error && !isMissingTable(error)) console.warn('daily_checkins upsert warning:', error.message)
    return !error
  } catch {
    return false
  }
}

export async function pullDailyCheckinsRemote(userId, limitDays = 30) {
  if (!userId) return null
  try {
    const sb = createClient()
    const { data, error } = await sb
      .from('daily_checkins')
      .select('date, weight, sleep, social_min, other_min, updated_at')
      .eq('user_id', userId)
      .order('date', { ascending: false })
      .limit(limitDays)
    if (error) {
      if (!isMissingTable(error)) console.warn('daily_checkins pull warning:', error.message)
      return null
    }
    const map = {}
    for (const r of data || []) {
      map[r.date] = {
        weight: r.weight == null ? null : Number(r.weight),
        sleep: r.sleep == null ? null : Number(r.sleep),
        socialMin: r.social_min == null ? null : Number(r.social_min),
        otherMin: r.other_min == null ? null : Number(r.other_min),
        updatedAt: r.updated_at,
      }
    }
    return map
  } catch {
    return null
  }
}
