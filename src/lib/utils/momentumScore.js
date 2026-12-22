// Daily momentum (-10 to +10): the one engine behind the dashboard ring and the header pill.
// Each factor is scaled and capped so no single backlog or lucky streak dominates.


import { getLocalDateStr } from '@/lib/utils/dates'

// The dashboard computes the full score; the header pill on other pages reads the last one.
const KEY = 'lokios_momentum'
export function readMomentum(todayStr = getLocalDateStr()) {
  try { const m = JSON.parse(localStorage.getItem(KEY) || 'null'); return m?.date === todayStr ? m : null } catch { return null }
}
