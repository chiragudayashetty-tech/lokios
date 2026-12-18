export function parentOptions(records, id, parentKey) {
  const byId = new Map(records.map(record => [record.id, record]));
  return records.filter(record => {
    const visited = new Set([id]);
    let current = record;
    while (current) {
      if (visited.has(current.id)) return false;
      visited.add(current.id);
      current = byId.get(current[parentKey]);
    }
    return true;
  });
}

export function documentText(node) {
  if (!node || typeof node !== 'object') return '';
  if (typeof node.text === 'string') return node.text;
  if (!Array.isArray(node.content)) return '';
  const separator = ['paragraph', 'heading'].includes(node.type) ? '' : ' ';
  return node.content.map(documentText).join(separator);
}

/** Each actionable task and milestone is counted once, regardless of hierarchy depth. */
export function goalRollups(goals, milestones, tasks) {
  const totals = new Map(goals.map(goal => [goal.id, { done: 0, total: 0 }]))
  const parents = new Map(goals.map(goal => [goal.id, goal.parent_goal_id]))
  for (const item of [...milestones, ...tasks]) {
    if (['failed', 'cancelled'].includes(item.status)) continue
    const completed = item.status === 'completed' || Boolean(item.done_at)
    const seen = new Set()
    let id = item.goal_id
    while (totals.has(id) && !seen.has(id)) {
      seen.add(id)
      const value = totals.get(id)
      value.total += 1
      if (completed) value.done += 1
      id = parents.get(id)
    }
  }
  return totals
}
