import clsx from 'clsx'
import { Check, Link as LinkIcon, Mail, MessageCircle, MoreHorizontal, Share, X } from 'lucide-react'
import { useEffect, useEffectEvent, useId, useRef, useState, type MouseEvent, type ReactNode, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { nativeShare } from '../lib/native'
import { SITE_URL } from '../lib/site'

type ShareProps = {
  /** App path to share, e.g. `/a/<id>` or `/u/<username>`. The shared URL is the website's address + path. */
  path: string
  title: string
  text?: string
  className?: string
  /** Custom trigger content. Defaults to the iOS-style share icon. */
  children?: ReactNode
}

const SHEET_MS = 220

/** In the iPhone app the page's own origin isn't a web address, so links point at the website. */
const shareUrl = (path: string) => (window.location.protocol.startsWith('http') ? window.location.origin : SITE_URL) + path

/** True on phones/tablets, where `navigator.share` opens the real OS share sheet. */
function prefersNativeShare() {
  return typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches
}

async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    // Older browsers / insecure contexts: fall back to a hidden textarea + execCommand.
    const el = document.createElement('textarea')
    el.value = value
    el.setAttribute('readonly', '')
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    el.remove()
    return ok
  }
}

/**
 * A share button that behaves like the native one. On touch devices with the Web Share API it opens the
 * OS share sheet (which has Copy built in); elsewhere it opens our own bottom sheet with Copy link,
 * Email, Message and, if available, More options.
 */
export function ShareButton({ path, title, text, className, children }: ShareProps) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  async function onClick(e: MouseEvent) {
    // The trigger lives inside clickable cards and links.
    e.preventDefault()
    e.stopPropagation()
    const url = shareUrl(path)
    if (await nativeShare({ title, text, url })) return
    if (prefersNativeShare()) {
      try {
        await navigator.share({ title, text, url })
        return
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        // Anything else (NotAllowedError, unsupported data, ...) → our own sheet.
      }
    }
    setOpen(true)
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={children ? undefined : 'Share'}
        aria-haspopup="dialog"
        className={className ?? 'icon-btn'}
        onClick={onClick}
      >
        {children ?? <Share className="h-[18px] w-[18px]" />}
      </button>
      {open && (
        <ShareSheet
          url={shareUrl(path)}
          title={title}
          text={text}
          onClosed={() => {
            setOpen(false)
            trigger.current?.focus()
          }}
        />
      )}
    </>
  )
}

function ShareSheet({ url, title, text, onClosed }: { url: string; title: string; text?: string; onClosed: () => void }) {
  const [shown, setShown] = useState(false)
  const [copied, setCopied] = useState(false)
  const copyBtn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const closing = useRef(false)
  const titleId = useId()

  const close = () => {
    if (closing.current) return
    closing.current = true
    setShown(false)
    window.setTimeout(onClosed, SHEET_MS)
  }
  const onEscape = useEffectEvent(close)

  // Slide in on the next frame, focus the main action, lock page scroll.
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setShown(true)
      copyBtn.current?.focus({ preventScroll: true })
    })
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      cancelAnimationFrame(raf)
      document.body.style.overflow = prevOverflow
    }
  }, [])

  // Escape closes; Tab stays inside the sheet.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onEscape()
      } else if (e.key === 'Tab' && panel.current) {
        const items = panel.current.querySelectorAll<HTMLElement>('button, a[href]')
        if (items.length === 0) return
        const first = items[0]
        const last = items[items.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!copied) return
    const t = window.setTimeout(() => setCopied(false), 1500)
    return () => window.clearTimeout(t)
  }, [copied])

  async function copy() {
    if (await copyText(url)) setCopied(true)
  }

  async function more() {
    try {
      await navigator.share({ title, text, url })
      close()
    } catch {
      // Cancelled or unavailable: keep the sheet open.
    }
  }

  const body = text ? `${text}\n${url}` : url
  const canShare = typeof navigator.share === 'function'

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
        className={clsx(
          'pb-safe relative w-full max-w-lg rounded-t-hero bg-surface shadow-float transition-transform ease-out motion-reduce:transition-none',
          shown ? 'translate-y-0' : 'translate-y-full',
        )}
        style={{ transitionDuration: `${SHEET_MS}ms` }}
      >
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-stone-200" aria-hidden />

        <div className="flex items-center gap-3 px-4 pt-3 pb-4">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-tile bg-paper text-basil-600">
            <Share className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div id={titleId} className="truncate text-[15px] font-semibold">
              {title}
            </div>
            <div className="mt-0.5 truncate font-mono text-xs text-stone-500">{url.replace(/^https?:\/\//, '')}</div>
          </div>
          <button type="button" className="icon-btn -mr-1 shrink-0 bg-paper" aria-label="Close" onClick={close}>
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="mx-4 h-px bg-line" />

        <div className="no-scrollbar flex gap-1 overflow-x-auto px-3 pt-4 pb-5">
          <ShareTile
            ref={copyBtn}
            label={copied ? 'Copied' : 'Copy link'}
            onClick={copy}
            active={copied}
            icon={copied ? <Check className="h-6 w-6" /> : <LinkIcon className="h-6 w-6" />}
          />
          <ShareTile
            href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`}
            label="Email"
            icon={<Mail className="h-6 w-6" />}
          />
          <ShareTile href={`sms:?&body=${encodeURIComponent(body)}`} label="Message" icon={<MessageCircle className="h-6 w-6" />} />
          {canShare && <ShareTile label="More options…" onClick={more} icon={<MoreHorizontal className="h-6 w-6" />} />}
        </div>
        <span className="sr-only" aria-live="polite">
          {copied ? 'Link copied' : ''}
        </span>
      </div>
    </div>,
    document.body,
  )
}

function ShareTile({
  ref,
  label,
  icon,
  onClick,
  href,
  active,
}: {
  ref?: Ref<HTMLButtonElement>
  label: string
  icon: ReactNode
  onClick?: () => void
  href?: string
  active?: boolean
}) {
  const circle = (
    <span
      className={clsx(
        'grid h-14 w-14 place-items-center rounded-full transition',
        active ? 'bg-basil-600 text-white' : 'bg-paper text-ink group-hover:bg-stone-200/70',
      )}
    >
      {icon}
    </span>
  )
  const cls =
    'group flex w-[76px] shrink-0 flex-col items-center gap-1.5 rounded-tile py-1 text-center text-xs font-medium text-stone-700 outline-none transition active:scale-95 focus-visible:ring-2 focus-visible:ring-basil-500'
  if (href)
    return (
      <a href={href} className={cls}>
        {circle}
        <span className="leading-tight">{label}</span>
      </a>
    )
  return (
    <button ref={ref} type="button" className={cls} onClick={onClick}>
      {circle}
      <span className="leading-tight">{label}</span>
    </button>
  )
}
