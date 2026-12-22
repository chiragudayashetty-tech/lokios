// Checklist: to-dos with a deadline. No XP — tasks pay XP, missions are the long goals.
// Items can link to a task and/or a mission. Shared by the Tasks page and the Claude connector.
import { createClient } from '@/lib/supabase/client'


const table = () => createClient().from('checklist_items')

export async function addChecklistItem(userId, { title, due_date = null, task_id = null, goal_id = null }) {
  const t = String(title || '').trim()
  if (!t) return { error: { message: 'Write the item first' } }
  const { data, error } = await table().insert({ user_id: userId, title: t, due_date: due_date || null, task_id: task_id || null, goal_id: goal_id || null }).select().single()
  return error ? { error } : { data }
}

async function updateChecklistItem(userId, id, patch) {
  const { data, error } = await table().update(patch).eq('id', id).eq('user_id', userId).select().single()
  return error ? { error } : { data }
}

export const setChecklistDone = (userId, id, done) => updateChecklistItem(userId, id, { done_at: done ? new Date().toISOString() : null })
