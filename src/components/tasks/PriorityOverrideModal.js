'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Lock, AlertTriangle, X } from 'lucide-react'
import { PRIORITY_1_OVERRIDE_PENALTY } from '@/lib/utils/focusRules'

export default function PriorityOverrideModal({ open, task, onClose, onConfirm }) {
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (reason.trim().length < 5 || submitting) return
    setSubmitting(true)
    try {
      await onConfirm(reason.trim())
      setReason('')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[1100] flex items-center justify-center p-4"
          style={{ background: 'rgba(5, 6, 12, 0.78)', backdropFilter: 'blur(8px)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="w-full max-w-md rounded-2xl p-5 border border-rose-500/30 bg-[#0d101b] shadow-2xl"
            initial={{ scale: 0.94, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2 text-rose-400">
                <Lock size={18} />
                <h2 className="font-display font-bold text-base text-white">Priority #1 is still open</h2>
              </div>
              <button type="button" onClick={onClose} className="text-slate-400 hover:text-white" aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] px-3 py-2.5 mb-3">
              <div className="text-[11px] uppercase tracking-wider text-amber font-semibold mb-0.5">Unfinished #1</div>
              <div className="text-sm text-white font-medium">{task?.title}</div>
            </div>

            <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2.5 mb-4 text-xs text-rose-200">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>
                Deferring with a reason unlocks new tasks today, but deducts <b>-{PRIORITY_1_OVERRIDE_PENALTY} XP</b> and can drop your level bar.
              </span>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <label className="text-xs font-medium text-slate-300">
                Genuine reason for holding it
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                  placeholder="Be honest — what genuinely blocked this?"
                  className="mt-1.5 w-full rounded-xl bg-white/[0.04] border border-white/[0.1] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-400/60"
                />
              </label>
              <div className="flex items-center justify-end gap-2">
                <button type="button" onClick={onClose} className="btn btn-ghost text-sm">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reason.trim().length < 5 || submitting}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-rose-500/90 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors"
                >
                  {submitting ? 'Applying…' : `Unlock (-${PRIORITY_1_OVERRIDE_PENALTY} XP)`}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
