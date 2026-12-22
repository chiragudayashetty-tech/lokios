// Vacation days: earned, never claimed for free. Every 3 levels earns one day,
// at most 5 can sit in the bank. On a vacation day nothing can cost XP and
// the day neither extends nor breaks the streak.
import { getSettings } from '@/lib/settings'

import { isLockDay } from '@/lib/utils/restart'

const vacationDays = (settings = getSettings()) => settings.vacationDays || []
/** Claimed vacation days only (the budget's no-limit rule). */
export const isClaimedVacationDay = (date, settings) => !!date && vacationDays(settings).includes(date)
/** Rest days: claimed vacation or the restart lock — no penalties, no auto-fails, streak paused. */
export const isVacationDay = (date, settings) => isClaimedVacationDay(date, settings) || isLockDay(date)
