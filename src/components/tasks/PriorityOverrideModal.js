'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Lock, AlertTriangle, Shield, X } from 'lucide-react'
import { PRIORITY_1_OVERRIDE_PENALTY } from '@/lib/utils/focusRules'

export default function PriorityOverrideModal({ open, task, shieldsAvailable = 0, onClose, onConfirm, onUseShield }) {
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
          style={{ background: 'rgba(0, 0, 0, 0.82)', backdropFilter: 'blur(8px)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="w-full max-w-md rounded-2xl p-5 border border-white/[0.1] bg-[#0a0a0d]"
            initial={{ scale: 0.96, y: 10, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2 text-orange-400">
                <Lock size={17} />
                <h2 className="font-semibold text-base text-white">Priority #1 is still open</h2>
              </div>
              <button type="button" onClick={onClose} className="text-zinc-500 hover:text-white" aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <div className="rounded-xl bg-black border border-white/[0.08] px-3 py-2.5 mb-3">
              <div className="text-[11px] uppercase tracking-wider text-orange-300 font-semibold mb-0.5">Unfinished #1</div>
              <div className="text-sm text-white font-medium">{task?.title}</div>
            </div>

            {shieldsAvailable > 0 && onUseShield && (
              <div className="mb-4 rounded-xl bg-sky-500/10 border border-sky-400/25 p-3 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2 text-xs text-sky-200">
                  <Shield size={15} className="shrink-0 mt-0.5 text-sky-300" />
                  <span>Sick or rest day? Use 1 Freeze Shield to waive the -{PRIORITY_1_OVERRIDE_PENALTY} XP penalty.</span>
                </div>
                <button
                  type="button"
                  onClick={async () => { await onUseShield(); setReason('') }}
                  className="shrink-0 px-3 py-1.5 rounded-xl bg-sky-400 text-[#04121d] text-xs font-bold"
                >
                  Use Shield
                </button>
              </div>
            )}

            <div className="flex items-start gap-2 rounded-xl bg-orange-500/10 border border-orange-500/25 px-3 py-2.5 mb-4 text-xs text-orange-200">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>
                Otherwise, deferring with a reason unlocks new tasks today and deducts <b>-{PRIORITY_1_OVERRIDE_PENALTY} XP</b>.
              </span>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <label className="text-xs font-medium text-zinc-300">
                Reason for deferring
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                  placeholder="What genuinely blocked this?"
                  className="mt-1.5 w-full rounded-xl bg-black border border-white/[0.1] px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-orange-400/60"
                />
              </label>
              <div className="flex items-center justify-end gap-2">
                <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reason.trim().length < 5 || submitting}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-orange-500 hover:bg-orange-400 disabled:opacity-40 disabled:cursor-not-allowed text-black transition-colors"
                >
                  {submitting ? 'Applying…' : `Defer (-${PRIORITY_1_OVERRIDE_PENALTY} XP)`}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
