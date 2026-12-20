import clsx from 'clsx'
import { Ban, Check, Flag, X } from 'lucide-react'
import { useEffect, useEffectEvent, useId, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { REPORT_DETAILS_MAX, REPORT_REASONS, reportContent, useBlock, type ReportKind, type ReportReason } from '../lib/safety'
import type { ProfileLite } from '../lib/types'
import { ErrorNote, Spinner } from './ui'

const SHEET_MS = 220

const NOUN: Record<ReportKind, string> = { activity: 'session', comment: 'comment', profile: 'account' }

type ReportSheetProps = {
  kind: ReportKind
  targetId: string | number
  /** Whose session, comment or profile this is. */
  person: Pick<ProfileLite, 'id' | 'username'>
  onClosed: () => void
  /** After blocking from the thank-you step. Leave the page here if it belongs to them. */
  onBlocked?: () => void
}

/** Bottom sheet: pick a reason, add details if you like, then a thank-you with the option to block. */
export function ReportSheet({ kind, targetId, person, onClosed, onBlocked }: ReportSheetProps) {
  const [shown, setShown] = useState(false)
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [sent, setSent] = useState(false)
  const { block, busy: blocking, error: blockError } = useBlock()
  const panel = useRef<HTMLDivElement>(null)
  const closing = useRef(false)
  const titleId = useId()
  const detailsId = useId()

  const close = () => {
    if (closing.current) return
    closing.current = true
    setShown(false)
    window.setTimeout(onClosed, SHEET_MS)
  }
  const onEscape = useEffectEvent(close)

  // Slide in on the next frame, lock page scroll.
  useEffect(() => {
    const raf = requestAnimationFrame(() => setShown(true))
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      cancelAnimationFrame(raf)
      document.body.style.overflow = prevOverflow
    }
  }, [])

  // Focus the sheet when it opens, and again when it turns into the thank-you.
  useEffect(() => {
    panel.current?.focus({ preventScroll: true })
  }, [sent])

  // Escape closes; Tab stays inside the sheet.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onEscape()
      } else if (e.key === 'Tab' && panel.current) {
        const items = panel.current.querySelectorAll<HTMLElement>('button:enabled, input:enabled, textarea:enabled')
        if (items.length === 0) return
        const first = items[0]
        const last = items[items.length - 1]
        const at = document.activeElement
        const outside = !panel.current.contains(at)
        if (e.shiftKey && (at === first || at === panel.current || outside)) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && (at === last || outside)) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!reason || busy) return
    setBusy(true)
    setError(null)
    try {
      await reportContent(kind, targetId, reason, details)
      setSent(true)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    // Portals still bubble React events to their React parents (cards, links): stop them here.
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        aria-hidden
        className={clsx(
          'absolute inset-0 bg-stone-950/40 transition-opacity ease-out motion-reduce:transition-none',
          shown ? 'opacity-100' : 'opacity-0',
        )}
        style={{ transitionDuration: `${SHEET_MS}ms` }}
        onClick={close}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={clsx(
          'pb-safe relative flex max-h-[calc(100dvh-env(safe-area-inset-top)-1rem)] w-full max-w-lg flex-col rounded-t-hero bg-surface shadow-float outline-none transition-transform ease-out motion-reduce:transition-none',
          shown ? 'translate-y-0' : 'translate-y-full',
        )}
        style={{ transitionDuration: `${SHEET_MS}ms` }}
      >
        <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-stone-200" aria-hidden />

        <div className="flex shrink-0 items-center gap-3 px-4 pt-3 pb-4">
          <div className={clsx('grid h-11 w-11 shrink-0 place-items-center rounded-tile', sent ? 'bg-basil-50 text-basil-600' : 'bg-paper text-stone-700')}>
            {sent ? <Check className="h-5 w-5" /> : <Flag className="h-5 w-5" />}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <h2 id={titleId} className="truncate text-[15px] font-semibold">
              {sent ? 'Thanks for telling us' : `Report this ${NOUN[kind]}`}
            </h2>
            <div className="mt-0.5 truncate font-mono text-xs text-stone-500">@{person.username}</div>
          </div>
          <button type="button" className="icon-btn -mr-1 shrink-0 bg-paper" aria-label="Close" onClick={close}>
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="mx-4 h-px shrink-0 bg-line" />

        {sent ? (
          <div className="space-y-4 overflow-y-auto px-4 pt-4 pb-5">
            <p className="text-sm leading-relaxed text-stone-600">
              We review every report and aim to act within 24 hours. We won’t tell @{person.username} that you reported them.
            </p>
            <p className="text-sm leading-relaxed text-stone-600">Don’t want to see them at all? You can block them too.</p>
            <ErrorNote error={blockError} />
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-secondary min-w-0 flex-1 text-red-600"
                disabled={blocking}
                onClick={() =>
                  void block(person, () => {
                    close()
                    onBlocked?.()
                  })
                }
              >
                {blocking ? <Spinner className="h-4 w-4" /> : <Ban className="h-4 w-4 shrink-0" />}
                <span className="truncate">Block @{person.username}</span>
              </button>
              <button type="button" className="btn-primary shrink-0" onClick={close}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="flex min-h-0 flex-col">
            <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain px-4 pt-4 pb-1">
              <fieldset>
                <legend className="label">What’s wrong?</legend>
                <div className="divide-y divide-stone-200/70 overflow-hidden rounded-tile bg-paper">
                  {REPORT_REASONS.map((r) => (
                    <label key={r.id} className="flex min-h-11 cursor-pointer items-center gap-3 px-4 py-2.5 text-[15px] font-medium">
                      <span className="min-w-0 flex-1">{r.label}</span>
                      <input
                        type="radio"
                        name="reason"
                        value={r.id}
                        checked={reason === r.id}
                        onChange={() => setReason(r.id)}
                        className="h-[18px] w-[18px] shrink-0 accent-ink"
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
              <div>
                <label className="label" htmlFor={detailsId}>
                  Anything else? (optional)
                </label>
                <textarea
                  id={detailsId}
                  className="input min-h-20 resize-none"
                  rows={2}
                  maxLength={REPORT_DETAILS_MAX}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                />
              </div>
              <ErrorNote error={error} />
            </div>
            <div className="shrink-0 px-4 pt-3 pb-5">
              <button className="btn-primary w-full" disabled={!reason || busy}>
                {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Send report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body,
  )
}
