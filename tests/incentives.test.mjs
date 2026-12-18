import test from 'node:test'
import assert from 'node:assert/strict'
import { robustAwardXP, robustRemoveXP } from '../src/lib/utils/xpFallback.js'
import { taskXp } from '../src/lib/utils/taskBoard.js'
import { sleepXpEscalated } from '../src/lib/utils/sleep.js'

test('negative awards do not reach the database, while undo revokes a credit', async () => {
  const calls = []
  globalThis.testClient = { rpc: async (...args) => { calls.push(args); return { data: 10, error: null } } }
  await robustAwardXP('user', -15, 'focus_aborted', 'abort', 'interrupted')
  assert.equal(calls.length, 0)
  await robustRemoveXP('user', 'task_complete', 'task-id', 15)
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], 'revoke_xp')
})

test('overdue completion retains the same reward', () => {
  const task = { difficulty: 'MEDIUM', due_date: '2020-01-01' }
  assert.equal(taskXp(task, '2026-12-01').net, taskXp(task, '2020-01-01').net)
})

test('recorded sleep cannot produce negative XP', () => {
  const result = sleepXpEscalated({ date: '2026-12-01', bedtime: '2026-12-01T03:00:00', wake_time: '2026-12-01T05:00:00' })
  assert.ok(result)
  assert.ok(result.xp >= 0)
  assert.ok(result.parts.every(part => part.xp >= 0))
})
