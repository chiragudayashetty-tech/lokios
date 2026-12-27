'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { hapticTap } from '@/lib/utils/celebrate'

export default function BudgetModeSwitch() {
  const pathname = usePathname() || ''
  const isBusiness = pathname.startsWith('/business')

  return (
    <div className="lm-seg shrink-0">
      <Link
        href="/budget"
        onClick={() => hapticTap()}
        className={`lm-seg-btn no-underline ${!isBusiness ? 'is-active' : ''}`}
        style={{ padding: '5px 12px', fontSize: '0.76rem' }}
      >
        Personal
      </Link>
      <Link
        href="/business"
        onClick={() => hapticTap()}
        className={`lm-seg-btn no-underline ${isBusiness ? 'is-active' : ''}`}
        style={{ padding: '5px 12px', fontSize: '0.76rem' }}
      >
        Business
      </Link>
    </div>
  )
}
