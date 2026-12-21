'use client'

import { motion, useMotionValue, useTransform } from 'framer-motion'
import { Check, Shield, Trash2 } from 'lucide-react'
import { hapticSuccess, hapticTap } from '@/lib/utils/celebrate'

/**
 * Swipe right → Done (emerald).
 * Swipe left → Skip / Use Freeze Shield (warm orange / ice).
 * Also tappable directly for desktop or one-tap use.
 */
export default function SwipeHabitRow({ habit, done, skipped, canShield, busy, onComplete, onUndo, onSkipOrShield, onDelete }) {
  const x = useMotionValue(0)
  const rightBg = useTransform(x, [0, 80], [0, 1])
  const leftBg = useTransform(x, [-80, 0], [1, 0])

  const handleDragEnd = (_, info) => {
    if (busy) return
    if (info.offset.x > 75) {
      if (!done) { hapticSuccess(); onComplete(habit) }
    } else if (info.offset.x < -75) {
      if (!done && !skipped) { hapticTap(); onSkipOrShield(habit) }
    }
  }

  return (
    <div className="relative rounded-2xl overflow-hidden select-none">
      {/* Right swipe background (Done) */}
      <motion.div
        style={{ opacity: rightBg }}
        className="absolute inset-0 bg-emerald-500/25 border border-emerald-400/30 flex items-center pl-4 text-emerald-300 text-xs font-semibold gap-1.5"
      >
        <Check size={16} strokeWidth={2.5} /> Done
      </motion.div>

      {/* Left swipe background (Skip / Shield) */}
      <motion.div
        style={{ opacity: leftBg }}
        className="absolute inset-0 bg-orange-500/20 border border-orange-400/30 flex items-center justify-end pr-4 text-orange-300 text-xs font-semibold gap-1.5"
      >
        {canShield ? <><Shield size={14} /> Use shield</> : 'Skip'}
      </motion.div>

      <motion.div
        drag="x"
        dragConstraints={{ left: -100, right: 100 }}
        dragElastic={0.22}
        dragSnapToOrigin
        onDragEnd={handleDragEnd}
        style={{ x }}
        className={`relative flex items-center gap-3.5 px-4 py-3.5 rounded-2xl border transition-colors ${
          done
            ? 'bg-[#08120e] border-emerald-500/25'
            : skipped
            ? 'bg-[#120d08] border-orange-500/25 opacity-75'
            : 'bg-[#0a0a0d] border-white/[0.08]'
        }`}
      >
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (done || skipped) { hapticTap(); onUndo(habit) }
            else { hapticSuccess(); onComplete(habit) }
          }}
          aria-label={done ? `Undo ${habit.title}` : `Complete ${habit.title}`}
          className={`opal-check ${done ? 'is-done' : ''}`}
        >
          <Check size={14} strokeWidth={3} />
        </button>

        <div className="flex-1 min-w-0">
          <div className={`text-[15px] font-medium leading-snug truncate ${done ? 'line-through text-zinc-500' : skipped ? 'text-orange-200/80' : 'text-zinc-100'}`}>
            {habit.title}
          </div>
          {skipped && (
            <div className="text-[11px] text-orange-300/80 mt-0.5">Skipped today</div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onDelete?.(habit)}
          className="opal-tap text-zinc-600 hover:text-rose-400 p-1.5 -mr-1 shrink-0"
          aria-label={`Delete ${habit.title}`}
        >
          <Trash2 size={14} />
        </button>
      </motion.div>
    </div>
  )
}
