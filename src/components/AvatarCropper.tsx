import { Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Spinner } from './ui'

const OUT_PX = 512
const MAX_ZOOM = 4

type Source = { el: CanvasImageSource; w: number; h: number }
/** cx/cy: the image point (in source pixels) at the centre of the circle. z: zoom, 1 = "cover". */
type View = { cx: number; cy: number; z: number }

/** Keep the zoom in range and the visible square inside the image, so the photo always covers the circle. */
function clampView(v: View, src: Source): View {
  const z = Math.min(MAX_ZOOM, Math.max(1, v.z))
  const half = Math.min(src.w, src.h) / (2 * z)
  return {
    z,
    cx: Math.min(src.w - half, Math.max(half, v.cx)),
    cy: Math.min(src.h - half, Math.max(half, v.cy)),
  }
}

/** The square of the source image that is visible in the stage (and becomes the avatar). */
function visibleRect(v: View, src: Source) {
  const side = Math.min(src.w, src.h) / v.z
  return { sx: v.cx - side / 2, sy: v.cy - side / 2, side }
}

/**
 * Zoom to `z`, keeping the image point under (fx, fy) (stage px from the centre) where it is,
 * then pan by (panX, panY) stage px. `size` is the stage's width in px.
 */
function zoomView(v: View, src: Source, size: number, z: number, fx = 0, fy = 0, panX = 0, panY = 0): View {
  const base = size / Math.min(src.w, src.h)
  const nz = Math.min(MAX_ZOOM, Math.max(1, z))
  const px = v.cx + fx / (base * v.z)
  const py = v.cy + fy / (base * v.z)
  return clampView({ z: nz, cx: px - (fx + panX) / (base * nz), cy: py - (fy + panY) / (base * nz) }, src)
}

/** Decode with EXIF orientation applied. createImageBitmap where it supports options, else an <img>. */
async function loadSource(file: Blob): Promise<{ src: Source; dispose: () => void }> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    return { src: { el: bitmap, w: bitmap.width, h: bitmap.height }, dispose: () => bitmap.close() }
  } catch {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.src = url
    try {
      await img.decode()
    } catch (e) {
      URL.revokeObjectURL(url)
      throw e
    }
    return { src: { el: img, w: img.naturalWidth, h: img.naturalHeight }, dispose: () => URL.revokeObjectURL(url) }
  }
}

/**
 * Full-screen sheet to crop a photo to a circle before it becomes an avatar.
 * Drag to move; pinch, scroll or use the slider to zoom. Returns a 512×512 JPEG.
 */
export function AvatarCropper({ file, onCancel, onDone }: { file: File; onCancel: () => void; onDone: (blob: Blob) => void }) {
  const [src, setSrc] = useState<Source | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [view, setView] = useState<View>({ cx: 0, cy: 0, z: 1 })
  const [size, setSize] = useState(0)
  const [working, setWorking] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())

  useEffect(() => {
    let dispose: (() => void) | undefined
    let cancelled = false
    loadSource(file).then(
      (r) => {
        if (cancelled) return r.dispose()
        dispose = r.dispose
        if (!r.src.w || !r.src.h) return setLoadError(true)
        setSrc(r.src)
        setView({ cx: r.src.w / 2, cy: r.src.h / 2, z: 1 })
      },
      () => !cancelled && setLoadError(true),
    )
    return () => {
      cancelled = true
      dispose?.()
    }
  }, [file])

  // Track the stage's size so the preview canvas stays sharp.
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setSize(entry.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Draw the preview: exactly the square that will be exported.
  useEffect(() => {
    const c = canvas.current
    if (!c || !src || !size) return
    const px = Math.round(size * (window.devicePixelRatio || 1))
    if (c.width !== px) c.width = c.height = px
    const ctx = c.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    const { sx, sy, side } = visibleRect(view, src)
    ctx.clearRect(0, 0, px, px)
    ctx.drawImage(src.el, sx, sy, side, side, 0, 0, px, px)
  }, [src, view, size])

  /** Zoom (to a value, or by a function of the current zoom) around a point; see zoomView. */
  function zoomAt(z: number | ((z: number) => number), fx = 0, fy = 0, panX = 0, panY = 0) {
    if (!src || !size) return
    setView((v) => zoomView(v, src, size, typeof z === 'function' ? z(v.z) : z, fx, fy, panX, panY))
  }

  // Wheel zoom (desktop). Native listener so preventDefault works (React's wheel listener is passive).
  useEffect(() => {
    const el = stage.current
    if (!el || !src || !size) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      const fx = e.clientX - r.left - r.width / 2
      const fy = e.clientY - r.top - r.height / 2
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      setView((v) => zoomView(v, src, size, v.z * Math.exp(-delta * 0.002), fx, fy))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [src, size])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !working && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel, working])

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!src) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const map = pointers.current
    const prev = map.get(e.pointerId)
    if (!prev || !src || !size) return
    const next = { x: e.clientX, y: e.clientY }
    if (map.size === 1) {
      const dx = next.x - prev.x
      const dy = next.y - prev.y
      map.set(e.pointerId, next)
      setView((v) => {
        const scale = (size / Math.min(src.w, src.h)) * v.z
        return clampView({ ...v, cx: v.cx - dx / scale, cy: v.cy - dy / scale }, src)
      })
      return
    }
    // Pinch: zoom by the change in finger distance around the midpoint, and pan with the midpoint.
    const other = [...map.entries()].find(([id]) => id !== e.pointerId)?.[1]
    map.set(e.pointerId, next)
    if (!other) return
    const d0 = Math.hypot(prev.x - other.x, prev.y - other.y)
    const d1 = Math.hypot(next.x - other.x, next.y - other.y)
    if (!d0) return
    const r = e.currentTarget.getBoundingClientRect()
    const mid0 = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 }
    const mid1 = { x: (next.x + other.x) / 2, y: (next.y + other.y) / 2 }
    const fx = mid0.x - r.left - r.width / 2
    const fy = mid0.y - r.top - r.height / 2
    zoomAt((z) => z * (d1 / d0), fx, fy, mid1.x - mid0.x, mid1.y - mid0.y)
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId)
  }

  async function confirm() {
    if (!src || working) return
    setWorking(true)
    try {
      const out = document.createElement('canvas')
      out.width = out.height = OUT_PX
      const ctx = out.getContext('2d')!
      ctx.fillStyle = '#ffffff' // transparent PNGs would otherwise turn black as JPEG
      ctx.fillRect(0, 0, OUT_PX, OUT_PX)
      ctx.imageSmoothingQuality = 'high'
      const { sx, sy, side } = visibleRect(view, src)
      ctx.drawImage(src.el, sx, sy, side, side, 0, 0, OUT_PX, OUT_PX)
      const blob = await new Promise<Blob | null>((res) => out.toBlob(res, 'image/jpeg', 0.9))
      if (!blob) throw new Error('Could not crop this photo')
      onDone(blob)
    } catch {
      setLoadError(true)
      setWorking(false)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-stone-950 pt-[env(safe-area-inset-top)] text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Crop profile photo"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex h-14 shrink-0 items-center justify-between px-2">
        <button type="button" className="btn text-stone-300" onClick={onCancel} disabled={working}>
          Cancel
        </button>
        <span className="text-sm font-semibold">Move and scale</span>
        <button type="button" className="btn bg-basil-500 text-white hover:bg-basil-600" onClick={confirm} disabled={!src || working}>
          {working ? <Spinner className="h-4 w-4 text-white" /> : 'Use photo'}
        </button>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center px-4">
        <div
          ref={stage}
          className="relative aspect-square cursor-grab touch-none overflow-hidden rounded-tile bg-black select-none active:cursor-grabbing"
          style={{ width: 'min(100%, 28rem, calc(100dvh - 13rem - env(safe-area-inset-top) - env(safe-area-inset-bottom)))' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
          {/* Circular mask: dims everything outside the circle, thin white ring on the edge. */}
          <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_9999px_rgb(12_10_8/0.6)] ring-1 ring-white/80" />
          {!src && (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-stone-300">
              {loadError ? 'Could not open this photo. Try a different one.' : <Spinner className="h-6 w-6 text-white" />}
            </div>
          )}
        </div>
      </div>

      <div className="pb-safe shrink-0 px-6 pt-4">
        <div className="mx-auto flex max-w-md items-center gap-3 pb-6">
          <button type="button" className="icon-btn text-stone-300 hover:bg-white/10" onClick={() => zoomAt((z) => z / 1.25)} disabled={!src} aria-label="Zoom out">
            <Minus className="h-5 w-5" />
          </button>
          <input
            type="range"
            className="h-11 min-w-0 flex-1 accent-basil-400"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={view.z}
            disabled={!src}
            onChange={(e) => zoomAt(+e.target.value)}
            aria-label="Zoom"
          />
          <button type="button" className="icon-btn text-stone-300 hover:bg-white/10" onClick={() => zoomAt((z) => z * 1.25)} disabled={!src} aria-label="Zoom in">
            <Plus className="h-5 w-5" />
          </button>
        </div>
        {loadError && src && <p className="-mt-3 pb-4 text-center text-sm text-red-300">Could not crop this photo. Try again.</p>}
      </div>
    </div>,
    document.body,
  )
}
