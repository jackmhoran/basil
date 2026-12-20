import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BellRing } from 'lucide-react'
import { useState } from 'react'
import { isNative } from '../lib/native'
import { enablePush, pushStatus } from '../lib/push'
import { Spinner } from './ui'

/**
 * iPhone app only. iOS lets an app ask for permission once, so we explain first and ask when tapped.
 * `always` also shows the on/off state, for Settings.
 */
export function PushOptIn({ always = false, className }: { always?: boolean; className?: string }) {
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const status = useQuery({ queryKey: ['pushStatus'], queryFn: pushStatus, enabled: isNative, staleTime: 0 }).data
  if (!isNative || !status || status === 'unsupported' || (!always && status !== 'prompt')) return null

  async function turnOn() {
    setBusy(true)
    qc.setQueryData(['pushStatus'], await enablePush())
    setBusy(false)
  }

  const text = {
    prompt: 'Get an alert when someone snaps, comments or asks to follow you.',
    granted: 'On. Change this in your iPhone’s Settings app.',
    denied: 'Off. Turn them on in your iPhone’s Settings app, under Basil.',
  }[status]
  return (
    <div className={className}>
      <div className="card flex items-center gap-3 p-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-basil-50 text-basil-700">
          <BellRing className="h-[18px] w-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">iPhone notifications</span>
          <span className="block text-sm text-stone-500">{text}</span>
        </span>
        {status === 'prompt' && (
          <button type="button" className="btn-primary btn-sm shrink-0" onClick={turnOn} disabled={busy}>
            {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Turn on'}
          </button>
        )}
      </div>
    </div>
  )
}
