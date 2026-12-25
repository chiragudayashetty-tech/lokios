'use client'

import { hapticTap } from '@/lib/utils/celebrate'

/**
 * A button that can be felt. iPhone only ticks when a real finger flips a native
 * switch (no script call works since iOS 26.5), so an unseen switch sits behind it.
 * Android gets navigator.vibrate.
 */
export default function Tap({ onTap, className = '', label, disabled, current, style, children }) {
  return (
    <label className={`tap ${className}`} style={style} aria-disabled={disabled || undefined}>
      <input
        type="checkbox" switch="" role="button" className="tap-switch" checked={false}
        disabled={disabled} aria-label={label} aria-current={current}
        onChange={(e) => { hapticTap(); onTap?.(e) }}
        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.click())}
      />
      {children}
    </label>
  )
}
