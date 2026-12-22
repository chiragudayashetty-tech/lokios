// Achievements (#29): build stats, evaluate, persist unlocks, pay XP once.
// One shared store so the gallery, the profile trophy case and the unlock
// service all read the same result.










let state = { list: [], earned: new Map(), stats: null, missing: false, ready: false, userId: null }
const listeners = new Set()
export const achievementSnapshot = () => state
export function subscribeAchievements(fn) { listeners.add(fn); return () => listeners.delete(fn) }
