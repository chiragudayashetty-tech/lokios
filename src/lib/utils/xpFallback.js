import { createClient } from '@/lib/supabase/client'
import { isHiatusDay } from '@/lib/utils/restart'
import { getLocalDateStr } from '@/lib/utils/dates'


/**
 * Strips trailing XP notation like `(-38 XP, -1.5x)`, `(+25 XP)`, `(-10 XP)`
 */
function cleanDescription(desc) {
  if (!desc || typeof desc !== 'string') return ''
  return desc.replace(/\s*\([-+]?\d+\s*xp[^)]*\)\s*$/i, '').trim()
}

/**
 * Extracts normalized routine name from habit description
 * Handles:
 * "Completed routine: 10k steps"
 * "Failed routine: 10k steps (-38 XP, -1.5x)"
 * "🚨 ESCALATING PENALTY (2 Days Missed): 10k steps (-38 XP, -1.5x)"
 * "Missed routine: 10k steps"
 */
function extractRoutineName(desc) {
  if (!desc || typeof desc !== 'string') return null
  const cleaned = cleanDescription(desc)
  const m = cleaned.match(/^(?:🚨\s*)?(?:escalating penalty.*?|completed routine|failed routine|missed routine|completed habit|failed habit|routine|habit):\s*(.+)$/i)
  if (m && m[1]) {
    return m[1].trim().toLowerCase()
  }
  return null
}

/**
 * Extracts normalized goal title from priority goal description
 * Handles:
 * "Completed Priority Goal: Restore meditation, speaking..."
 * "Failed Priority Goal: Restore meditation, speaking... (-38 XP, -1.5x)"
 */
function extractPriorityGoalName(desc) {
  if (!desc || typeof desc !== 'string') return null
  const cleaned = cleanDescription(desc)
  const m = cleaned.match(/^(?:completed priority goal|failed priority goal|priority goal completed|priority goal failed|priority goal #\d+|priority goal):\s*(.+)$/i)
  if (m && m[1]) {
    return m[1].trim().toLowerCase()
  }
  return null
}

/**
 * Extracts normalized task title from task description
 * Handles:
 * "Completed task: Finish shoot + start editing"
 * "Failed task: Finish shoot + start editing (-15 XP, -1.5x)"
 * "Procrastination: Pushed Finish shoot + start editing to tomorrow (-10 XP)"
 */
function extractTaskName(desc) {
  if (!desc || typeof desc !== 'string') return null
  const cleaned = cleanDescription(desc)
  const m = cleaned.match(/^(?:🚨\s*)?(?:escalating penalty.*?|completed task|failed task|procrastination:\s*pushed|task):\s*(.+)$/i)
  if (m && m[1]) {
    let t = m[1].trim()
    t = t.replace(/\s+to tomorrow\s*$/i, '').trim()
    return t.toLowerCase()
  }
  return null
}

/** Marker appended to descriptions when source_id can't be stored (uuid column). */
const sidMarker = (sourceId) => ` [#${sourceId}]`

async function findBySourceId(supabase, userId, sourceId) {
  const rows = []
  const { data: exact, error } = await supabase.from('xp_history').select('id, amount').eq('user_id', userId).eq('source_id', sourceId)
  if (!error && exact) rows.push(...exact)
  const { data: tagged } = await supabase.from('xp_history').select('id, amount').eq('user_id', userId).like('description', `%[#${sourceId}]`)
  for (const r of tagged || []) if (!rows.some(x => x.id === r.id)) rows.push(r)
  return rows
}

// ═══════════════════════════════════════════════════════════════════════════
// XP ENGINE v2
// Awards go through the award_xp / revoke_xp Postgres functions
// (supabase/migrations/20261004_xp_engine_v2.sql): one ledger row per
// source_id, and the balance moves in the same transaction, so concurrent
// awards can't lose XP and nothing is matched by description.
// Until that migration is applied, the legacy client-side path below is used.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Broadcast an XP change so the shell refreshes the profile / momentum and shows
 * an XP toast immediately (no dependence on Supabase Realtime being enabled).
 */
function notifyXpChanged(detail) {
  if (typeof window === 'undefined') return
  try { window.dispatchEvent(new CustomEvent('lokios:xp-changed', { detail })) } catch {}
}

let rpcAvailable = null // null = unknown, true / false once probed

// Missing function, or a schema mismatch (e.g. source_id still uuid: 42883 / 22P02):
// fall back to the legacy client path instead of silently dropping XP.
function isMissingFunction(error) {
  return error && (['PGRST202', '42883', '22P02', '42804'].includes(error.code) || /could not find the function|operator does not exist|invalid input syntax for type uuid/i.test(error.message || ''))
}

/** Local calendar date an XP event belongs to. */
function resolveOccurredOn(sourceId, customCreatedAt) {
  if (customCreatedAt) return getLocalDateStr(new Date(customCreatedAt))
  const match = sourceId && String(sourceId).match(/(\d{4}-\d{2}-\d{2})/)
  return match ? match[1] : getLocalDateStr(new Date())
}

/**
 * Award (or re-award) XP for one action. Re-awarding the same sourceId replaces
 * the previous amount, so toggling complete → failed → complete never double-counts.
 */
export async function robustAwardXP(userId, amount, sourceType, sourceId, description, statCategory = 'discipline', customCreatedAt = null) {
  if (!userId) return false
  // Ordinary actions can award XP, but never create a penalty. Revocations use
  // robustRemoveXP and remain available for undoing actual credited actions.
  if (Number(amount) <= 0 || /^(sleep|weight|journal)(?:_|$)/i.test(sourceType || '')) return true
  if (isHiatusDay()) return true // hiatus: XP is frozen
  if (rpcAvailable !== false && sourceId) {
    const { error } = await createClient().rpc('award_xp', {
      p_amount: Math.round(Number(amount) || 0),
      p_source_type: sourceType,
      p_source_id: String(sourceId),
      p_description: description || null,
      p_stat_category: statCategory || 'discipline',
      p_occurred_on: resolveOccurredOn(sourceId, customCreatedAt),
    })
    if (!error) {
      rpcAvailable = true
      notifyXpChanged({ amount: Math.round(Number(amount) || 0), sourceType, sourceId: String(sourceId), description })
      return true
    }
    if (isMissingFunction(error)) rpcAvailable = false
    else { console.error('award_xp failed:', error); return false }
  }
  const ok = await legacyAwardXP(userId, amount, sourceType, sourceId, description, statCategory, customCreatedAt)
  notifyXpChanged({ amount: Math.round(Number(amount) || 0), sourceType, sourceId: sourceId ? String(sourceId) : null, description })
  return ok
}

/**
 * Remove an action's XP. With a sourceId, that exact ledger row is revoked.
 * With no prior row and a fixedAmount, a one-off deduction is recorded instead.
 * Never deletes by type or by description.
 */
export async function robustRemoveXP(userId, sourceType, sourceId, fixedAmount = null, description = null) {
  // A missing prior credit must never turn an undo into a new deduction.
  fixedAmount = null
  if (!userId) return false
  if (rpcAvailable !== false) {
    const supabase = createClient()
    let removed = 0
    if (sourceId) {
      const { data, error } = await supabase.rpc('revoke_xp', { p_source_id: String(sourceId) })
      if (error) {
        if (isMissingFunction(error)) rpcAvailable = false
        else { console.error('revoke_xp failed:', error); return false }
      } else {
        rpcAvailable = true
        removed = Number(data) || 0
        if (removed) notifyXpChanged({ amount: -removed, sourceType, sourceId: String(sourceId), silent: true })
      }
    }
    if (rpcAvailable !== false) {
      if (!removed && fixedAmount) {
        return robustAwardXP(
          userId,
          -Math.abs(fixedAmount),
          sourceType ? `${sourceType}_reversed` : 'xp_deduction',
          `${sourceType || 'xp'}_deduction_${sourceId || Date.now()}`,
          description || `↩ Action Reversed: ${sourceType || 'XP Deduction'}`
        )
      }
      return true
    }
  }
  const ok = await legacyRemoveXP(userId, sourceType, sourceId, fixedAmount, description)
  notifyXpChanged({ amount: 0, sourceType, sourceId, silent: true })
  return ok
}

/**
 * LEGACY: client-side award with description-based dedupe. Fallback only.
 * 
 * For habits, sourceId = `habit_${habitId}_${targetDate}` (e.g. `habit_abc123_2026-08-22`).
 * If a previous XP entry exists for the same entity or action on that date,
 * it is deleted and its amount deducted from profiles.total_xp BEFORE
 * the new entry is inserted. This ensures exactly 1 XP record per habit per day.
 */
async function legacyAwardXP(
  userId,
  amount,
  sourceType,
  sourceId,
  description,
  statCategory = 'discipline',
  customCreatedAt = null
) {
  const supabase = createClient()
  if (!userId) return false

  // Step 1: Find and remove previous / conflicting XP entries for this exact entity or action
  try {
    let matchedIds = []
    let oldXpTotal = 0

    // A. Match by sourceId across all source_types
    if (sourceId) {
      const exact = await findBySourceId(supabase, userId, sourceId)

      if (exact && exact.some(r => Number(r.amount) < 0)) return false // Preserve historical penalties.
      if (exact && exact.length > 0) {
        matchedIds.push(...exact.map(r => r.id))
        oldXpTotal += exact.reduce((sum, r) => sum + (r.amount || 0), 0)
      }
    }

    // B. Match by normalized routine / goal / task description on the same date
    const routineName = extractRoutineName(description)
    const priorityGoalName = extractPriorityGoalName(description)
    const taskName = extractTaskName(description)

    let entryDateStr = customCreatedAt ? getLocalDateStr(new Date(customCreatedAt)) : null
    if (!entryDateStr && sourceId) {
      const match = sourceId.match(/(\d{4}-\d{2}-\d{2})/)
      if (match) entryDateStr = match[1]
    }
    if (!entryDateStr) entryDateStr = getLocalDateStr(new Date())

    if (routineName || priorityGoalName || taskName) {
      const { data: dateRows } = await supabase.from('xp_history')
        .select('id, amount, description')
        .eq('user_id', userId)
        .gte('created_at', `${entryDateStr}T00:00:00.000Z`)
        .lte('created_at', `${entryDateStr}T23:59:59.999Z`)

      if (dateRows && dateRows.length > 0) {
        for (const row of dateRows) {
          if (matchedIds.includes(row.id) || Number(row.amount) < 0) continue
          let isMatch = false
          if (routineName && extractRoutineName(row.description) === routineName) {
            isMatch = true
          } else if (priorityGoalName && extractPriorityGoalName(row.description) === priorityGoalName) {
            isMatch = true
          } else if (taskName && extractTaskName(row.description) === taskName) {
            isMatch = true
          }
          if (isMatch) {
            matchedIds.push(row.id)
            oldXpTotal += (row.amount || 0)
          }
        }
      }
    }

    if (matchedIds.length > 0) {
      const { error: delErr } = await supabase.from('xp_history').delete().in('id', matchedIds).eq('user_id', userId)
      if (delErr) {
        for (const mid of matchedIds) {
          await supabase.from('xp_history').delete().eq('id', mid).eq('user_id', userId)
        }
      }

      if (oldXpTotal !== 0) {
        const { data: prof } = await supabase.from('profiles').select('total_xp').eq('id', userId).single()
        if (prof) {
          await supabase.from('profiles').update({
            total_xp: Math.max(0, (prof.total_xp || 0) - oldXpTotal)
          }).eq('id', userId)
        }
      }
    }
  } catch (err) {
    console.warn('XP cleanup failed (non-fatal):', err)
  }

  // Determine created_at timestamp
  let entryCreatedAt = customCreatedAt
  if (!entryCreatedAt && sourceId) {
    const match = sourceId.match(/(\d{4}-\d{2}-\d{2})/)
    if (match && match[1]) {
      const targetDateStr = match[1]
      const todayStr = getLocalDateStr(new Date())
      if (targetDateStr === todayStr) {
        entryCreatedAt = new Date().toISOString()
      } else {
        entryCreatedAt = `${targetDateStr}T12:00:00.000Z`
      }
    }
  }
  if (!entryCreatedAt) {
    entryCreatedAt = new Date().toISOString()
  }

  // Step 2: Insert into xp_history with progressive fallbacks for missing schema columns
  const fullPayload = {
    user_id: userId,
    amount,
    source_type: sourceType,
    source_id: sourceId || null,
    description: description || null,
    stat_category: statCategory || 'discipline',
    created_at: entryCreatedAt
  }

  let { error: insertErr } = await supabase.from('xp_history').insert(fullPayload)

  if (insertErr) {
    console.warn('Full payload XP insert failed, retrying without stat_category:', insertErr.message || insertErr)
    const payloadNoCat = { ...fullPayload }
    delete payloadNoCat.stat_category
    let { error: err2 } = await supabase.from('xp_history').insert(payloadNoCat)
    
    if (err2) {
      console.warn('Insert without stat_category failed, retrying minimal payload without source_id:', err2.message || err2)
      const payloadMinimal = { ...payloadNoCat, description: `${payloadNoCat.description || ''}${sidMarker(sourceId)}`.trim() }
      delete payloadMinimal.source_id
      let { error: err3 } = await supabase.from('xp_history').insert(payloadMinimal)
      if (err3) {
        console.error('All xp_history insert fallbacks failed:', err3.message || err3)
      }
    }
  }

  // Step 3: ALWAYS update profiles.total_xp so XP is NEVER lost!
  try {
    const { data: prof } = await supabase.from('profiles').select('total_xp').eq('id', userId).single()
    if (prof) {
      await supabase.from('profiles').update({
        total_xp: Math.max(0, (prof.total_xp || 0) + amount)
      }).eq('id', userId)
    }
  } catch (e) {
    console.error('Profile XP update failed:', e)
  }

  return true
}

/**
 * Remove an action's XP cleanly by deleting the original entry rather than polluting the timeline with duplicate reversal rows.
 */
async function legacyRemoveXP(userId, sourceType, sourceId, fixedAmount = null, description = null) {
  const supabase = createClient()
  if (!userId) return false

  let deductionAmount = 0
  let matchedIds = []

  // Step 1: Look for matching xp_history entries for sourceId, sourceType, or description
  try {
    if (sourceId) {
      const items = await findBySourceId(supabase, userId, sourceId)
      const credited = (items || []).filter(r => Number(r.amount) > 0)
      if (credited.length > 0) {
        matchedIds.push(...credited.map(r => r.id))
        deductionAmount += credited.reduce((sum, r) => sum + (r.amount || 0), 0)
      }
    }
    // (Deleting every row of a source_type when no id was given was removed: it wiped history.)

    if (description && matchedIds.length === 0) {
      const routineName = extractRoutineName(description)
      const priorityGoalName = extractPriorityGoalName(description)
      const taskName = extractTaskName(description)

      const { data: allUserHistory } = await supabase.from('xp_history')
        .select('id, amount, description')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(100)

      if (allUserHistory) {
        for (const row of allUserHistory) {
          let isMatch = false
          if (routineName && extractRoutineName(row.description) === routineName) isMatch = true
          else if (priorityGoalName && extractPriorityGoalName(row.description) === priorityGoalName) isMatch = true
          else if (taskName && extractTaskName(row.description) === taskName) isMatch = true
          else if (row.description && row.description.toLowerCase().includes(description.toLowerCase())) isMatch = true

          if (isMatch && Number(row.amount) > 0) {
            matchedIds.push(row.id)
            deductionAmount += (row.amount || 0)
          }
        }
      }
    }
  } catch (err) {
    console.warn('Failed to query xp_history during remove:', err)
  }

  // Step 2: If previous matching entries exist, delete them and adjust profile total_xp!
  if (matchedIds.length > 0) {
    try {
      const { error: delErr } = await supabase.from('xp_history').delete().in('id', matchedIds).eq('user_id', userId)
      if (delErr) {
        for (const mid of matchedIds) {
          await supabase.from('xp_history').delete().eq('id', mid).eq('user_id', userId)
        }
      }
      if (deductionAmount !== 0) {
        const { data: prof } = await supabase.from('profiles').select('total_xp').eq('id', userId).single()
        if (prof) {
          await supabase.from('profiles').update({
            total_xp: Math.max(0, (prof.total_xp || 0) - deductionAmount)
          }).eq('id', userId)
        }
      }
      return true
    } catch (delErr) {
      console.error('Failed to delete xp_history entries during remove:', delErr)
    }
  }

  // Step 3: Fallback if no prior record was found to delete, and fixedAmount provided
  if (deductionAmount === 0 && fixedAmount) {
    const finalNegativeAmount = -Math.abs(fixedAmount)
    const logDesc = description || `↩ Action Reversed: ${sourceType || 'XP Deduction'}`

    try {
      await supabase.from('xp_history').insert({
        user_id: userId,
        amount: finalNegativeAmount,
        source_type: sourceType ? `${sourceType}_reversed` : 'xp_deduction',
        source_id: sourceId || null,
        description: logDesc,
        created_at: new Date().toISOString()
      })
      const { data: prof } = await supabase.from('profiles').select('total_xp').eq('id', userId).single()
      if (prof) {
        await supabase.from('profiles').update({ total_xp: Math.max(0, (prof.total_xp || 0) + finalNegativeAmount) }).eq('id', userId)
      }
    } catch (e) {
      console.error('Failed to update profile total_xp during deduction:', e)
    }
  }

  return true
}

/**
 * Paginated fetch helper for xp_history to bypass PostgREST's default 1,000-row limit.
 * Fetches all matching rows across multiple pages of 1,000 until exhausted.
 */
export async function fetchAllXpHistory(supabase, userId, select = '*', orderAscending = false) {
  if (!supabase || !userId) return []
  const PAGE_SIZE = 1000
  let allRows = []
  let from = 0
  let hasMore = true

  while (hasMore) {
    const to = from + PAGE_SIZE - 1
    const { data, error } = await supabase
      .from('xp_history')
      .select(select)
      .eq('user_id', userId)
      .order('created_at', { ascending: orderAscending })
      .range(from, to)

    if (error) {
      console.error('Error in fetchAllXpHistory:', error)
      break
    }

    if (!data || data.length === 0) {
      break
    }

    allRows.push(...data)

    if (data.length < PAGE_SIZE) {
      hasMore = false
    } else {
      from += PAGE_SIZE
    }
  }

  return allRows
}
