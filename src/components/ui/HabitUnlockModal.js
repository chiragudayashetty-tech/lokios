'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Sparkles } from 'lucide-react'
import { celebrateBig } from '@/lib/utils/celebrate'
import { useEffect } from 'react'

export default function HabitUnlockModal({ open, slots, onClose }) {
  useEffect(() => {
    if (open) celebrateBig()
  }, [open])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="levelup-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Habit slot unlocked"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="levelup-card"
            initial={{ scale: 0.7, y: 30, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 20 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="levelup-rays" />
            <motion.div
              className="levelup-gem"
              style={{ overflow: 'hidden', padding: 0, background: '#070709', border: '1px solid rgba(214,185,126,0.45)' }}
              initial={{ rotate: -35, scale: 0.45 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 280, damping: 14 }}
            >
              <img
                src="/images/trophy-emblem.jpg"
                alt="Unlocked emblem"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </motion.div>
            <div className="levelup-kicker flex items-center justify-center gap-1.5">
              <Sparkles size={13} /> 10 consistent days
            </div>
            <div className="levelup-title">+1 Habit Slot Unlocked!</div>
            <div className="levelup-sub">
              You earned it. Your routine cap is now <b>{slots}/10</b> habits.
            </div>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Awesome
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
