import clsx from 'clsx'
import { ChevronLeft } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'

/**
 * Goes back in the app's history; if the page was opened directly (e.g. from a shared link),
 * goes to `fallback` instead so the button never leaves Basil.
 */
export function BackButton({ fallback = '/', label = 'Back', className }: { fallback?: string; label?: string; className?: string }) {
  const nav = useNavigate()
  const loc = useLocation()
  return (
    <button
      type="button"
      onClick={() => (loc.key !== 'default' ? nav(-1) : nav(fallback, { replace: true }))}
      className={clsx('-ml-2 inline-flex h-10 items-center gap-0.5 rounded-full pr-3 pl-1.5 text-[15px] font-medium text-stone-700 transition hover:bg-stone-900/5 active:scale-95', className)}
    >
      <ChevronLeft className="h-5 w-5" strokeWidth={2.25} />
      {label}
    </button>
  )
}
