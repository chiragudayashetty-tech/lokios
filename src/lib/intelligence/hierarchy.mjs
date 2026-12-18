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
