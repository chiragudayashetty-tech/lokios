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

test('reports count only in-window completions and measured estimation error', async () => {
  const { summarizeWork } = await import('../src/lib/intelligence/engine.mjs')
  const result = summarizeWork([
    { status: 'completed', completed_at: '2027-01-05T12:00Z', estimate_minutes: 60, actual_minutes: 40 },
    { status: 'completed', completed_at: '2027-01-05T13:00Z', estimate_minutes: 30 },
    { status: 'completed', completed_at: '2027-02-01T13:00Z', estimate_minutes: 30, actual_minutes: 15 },
  ], '2027-01-01', '2027-01-31')
  assert.equal(result.completed.length, 2)
  assert.equal(result.measured, 1)
  assert.equal(result.meanError, 20)
})

test('business projections preserve unknown pace and effort', async () => {
  const { projectTarget } = await import('../src/lib/intelligence/engine.mjs')
  assert.deepEqual(projectTarget(10, 4, 3, 30), { remaining: 6, requiredPerDay: 2, workloadMinutes: 180 })
  assert.deepEqual(projectTarget(10, 4, 0, 0), { remaining: 6, requiredPerDay: null, workloadMinutes: null })
})

test('parent selection excludes descendants and search includes marked text', async () => {
  const { parentOptions, documentText } = await import('../src/lib/intelligence/hierarchy.mjs')
  const records = [{id:'a'}, {id:'b',parent_id:'a'}, {id:'c',parent_id:'b'}, {id:'d'}]
  assert.deepEqual(parentOptions(records, 'a', 'parent_id').map(record => record.id), ['d'])
  assert.equal(documentText({type:'paragraph',content:[{text:'Loki'}, {text:'OS',marks:[{type:'bold'}]}]}), 'LokiOS')
})

test('goal rollups count descendant milestones and tasks once and ignore cancelled work', async () => {
  const { goalRollups } = await import('../src/lib/intelligence/hierarchy.mjs')
  const goals = [{ id: 'top' }, { id: 'child', parent_goal_id: 'top' }, { id: 'leaf', parent_goal_id: 'child' }]
  const totals = goalRollups(goals, [{ goal_id: 'leaf', done_at: '2027-01-05' }], [
    { goal_id: 'child', status: 'pending' }, { goal_id: 'leaf', status: 'cancelled' },
  ])
  assert.deepEqual(totals.get('top'), { done: 1, total: 2 })
  assert.deepEqual(totals.get('leaf'), { done: 1, total: 1 })
})

test('ideas distinguish candidate goal links from unknown effort and capacity', async () => {
  const { assessOpportunity } = await import('../src/lib/intelligence/engine.mjs')
  const goals = [{ title: 'Workshop outreach', status: 'active' }, { title: 'Workshop archive', status: 'completed' }]
  assert.deepEqual(assessOpportunity('Workshop handouts', goals, null), { matches: goals.slice(0, 1), availableMinutes: null, hasUnknownWork: false })
})

test('explicit task estimates outrank cohort corrections and raw measurements stay intact', async () => {
  const { estimateEffort, durationCohort } = await import('../src/lib/intelligence/engine.mjs')
  const task = { category: 'editing', difficulty: 'MEDIUM' }
  const settings = { durationCorrections: { [durationCohort(task)]: 75 } }
  assert.equal(estimateEffort(task, [], settings).minutes, 75)
  assert.equal(estimateEffort({ ...task, estimate_minutes: 30 }, [], settings).minutes, 30)
})

for (const days of [7, 30]) {
  test(`after ${days} days away, open work stays visible without changing records`, () => {
    const task = Object.freeze({ id: 'important', status: 'pending', due_date: '2027-01-01', deadline_type: 'fixed' })
    const date = new Date(Date.UTC(2027, 0, 1 + days)).toISOString().slice(0, 10)
    assert.equal(rankTasks([task], [], date)[0].task, task)
  })
}
