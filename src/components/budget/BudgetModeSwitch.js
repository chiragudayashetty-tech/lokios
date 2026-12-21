'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { hapticTap } from '@/lib/utils/celebrate'

export default function BudgetModeSwitch() {
  const pathname = usePathname() || ''
  const isBusiness = pathname.startsWith('/business')

  return (
    <div className="flex items-center gap-1 p-1 mb-4 rounded-2xl bg-[#0a0a0d] border border-white/[0.08] w-fit">
      <Link
        href="/budget"
        onClick={() => hapticTap()}
        className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
          !isBusiness ? 'bg-sky-400/15 text-sky-300 border border-sky-400/25' : 'text-zinc-500 hover:text-zinc-200 border border-transparent'
        }`}
      >
        Personal
      </Link>
      <Link
        href="/business"
        onClick={() => hapticTap()}
        className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
          isBusiness ? 'bg-sky-400/15 text-sky-300 border border-sky-400/25' : 'text-zinc-500 hover:text-zinc-200 border border-transparent'
        }`}
      >
        Business
      </Link>
    </div>
  )
}
