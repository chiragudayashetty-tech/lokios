import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyDeadline, estimateEffort, planCapacity, rankTasks } from '../src/lib/intelligence/engine.mjs'

test('unclassified deadlines remain distinct from fixed commitments', () => {
  assert.equal(classifyDeadline({ due_date: '2027-01-05' }), 'unclassified')
  assert.equal(classifyDeadline({ due_date: '2027-01-05', deadline_type: 'fixed' }), 'fixed')
})

test('fixed commitments outrank flexible goals using configurable scores', () => {
  const tasks = [{ id: 'goal', goal_id: 'g' }, { id: 'fixed', due_date: '2027-01-05', deadline_type: 'fixed' }]
  const goals = [{ id: 'g', status: 'active' }]
  assert.equal(rankTasks(tasks, goals, '2027-01-05')[0].task.id, 'fixed')
  assert.equal(rankTasks(tasks, goals, '2027-01-05', { deadlineWeight: 0 })[0].task.id, 'goal')
})

test('duration learning uses recorded measurements and respects explicit estimates', () => {
  const task = { id: 'new', category: 'editing', difficulty: 'MEDIUM' }
  const history = [15, 20, 150].map((actual_minutes, id) => ({ ...task, id, actual_minutes, status: 'completed' }))
  assert.equal(estimateEffort(task, history.slice(0, 2), { learnDurations: true }).minutes, null)
  assert.equal(estimateEffort(task, history, { learnDurations: true }).minutes, 20)
  assert.equal(estimateEffort({ ...task, estimate_minutes: 45 }, history, { learnDurations: true }).minutes, 45)
  assert.equal(estimateEffort(task, history, { learnDurations: false }).count, 0)
})

test('buffer limits the work placed in capacity and unknown effort is explicit', () => {
  const ranked = [70, 20, null].map(minutes => ({ effort: { minutes } }))
  const result = planCapacity(ranked, 100)
  assert.equal(result.capacity, 80)
  assert.equal(result.used, 70)
  assert.equal(result.overflow.length, 1)
  assert.equal(result.unknown.length, 1)
})

test('after inactivity, an overdue task remains actionable without penalties or writes', () => {
  const task = { id: 'old', status: 'pending', due_date: '2027-01-02' }
  const [result] = rankTasks([task], [], '2027-02-05')
  assert.deepEqual(result.reasons, ['Due date has passed'])
  assert.equal(task.status, 'pending')
})

test('calendar suggestions use gaps, merge overlaps and reserve buffer', async () => {
  const { scheduleAroundCalendar } = await import('../src/lib/intelligence/engine.mjs')
  const ranked = [50, 60, 50].map(minutes => ({ effort: { minutes } }))
  const events = [
    { start_time: '2027-01-05T10:00Z', end_time: '2027-01-05T11:00Z' },
    { start_time: '2027-01-05T10:30Z', end_time: '2027-01-05T11:30Z' },
  ]
  const result = scheduleAroundCalendar(ranked, events, '2027-01-05T09:00Z', '2027-01-05T13:00Z', 20)
  assert.equal(result.capacity, 120)
  assert.equal(result.blocks[1].start, '2027-01-05T11:30:00.000Z')
  assert.equal(result.overflow.length, 1)
})
