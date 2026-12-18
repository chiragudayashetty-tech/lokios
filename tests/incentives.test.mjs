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

test('saving sleep preserves historical XP by performing only the sleep-log write', async () => {
  const { saveSleepAction } = await import('../src/lib/actions/sleepLog.js')
  let row
  globalThis.testClient = {
    from(table) {
      assert.equal(table, 'sleep_logs')
      return { upsert(value) {
        row = value
        return { select: () => ({ single: async () => ({ data: row, error: null }) }) }
      } }
    },
    rpc() { assert.fail('Sleep logging must neither award nor revoke XP') },
  }
  const result = await saveSleepAction({
    userId: 'user',
    date: '2027-01-05',
    bedtime: '2027-01-04T23:00:00.000Z',
    wake_time: '2027-01-05T07:00:00.000Z',
    quality: 3,
  })
  assert.equal(result.data.duration_minutes, 480)
  assert.equal(result.sleepXp, null)
})

test('wellness awards cannot invoke the XP ledger', async () => {
  globalThis.testClient = { rpc: () => assert.fail('Wellness must not change XP') }
  for (const source of ['sleep_score', 'weight_log', 'journal_complete']) {
    assert.equal(await robustAwardXP('user', 10, source, 'test', 'wellness'), true)
  }
})
