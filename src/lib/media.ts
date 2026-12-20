import { supabase } from './supabase'
import type { MediaKind } from './types'

export const LIMITS = {
  maxFiles: 6,
  imageSourceBytes: 15 * 1024 * 1024,
  audioBytes: 10 * 1024 * 1024,
  /** Uploaded video cap (= media bucket limit). Videos are compressed on-device first; see lib/video.ts. */
  videoBytes: 25 * 1024 * 1024,
  /** Largest video we'll try to open in the editor. Read in chunks, so this is about patience, not memory. */
  videoSourceBytes: 2 * 1024 * 1024 * 1024,
  imageMaxPx: 2048,
}

/** Keep in sync with VIDEO_LIMITS.maxClipSeconds in lib/video.ts. */
export const VIDEO_MAX_SECONDS = 90

export function avatarUrl(path: string | null | undefined): string | null {
  if (!path) return null
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
}

export function kindOf(file: File): MediaKind | null {
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('video/')) return 'video'
  if (file.type.startsWith('audio/')) return 'audio'
  return null
}

/** Returns an error message if the file can't be attached, else null. */
export function validateFile(file: File): string | null {
  const kind = kindOf(file)
  const mb = (b: number) => `${Math.round(b / 1024 / 1024)} MB`
  if (!kind) return `${file.name}: only images, video and audio are supported`
  if (kind === 'image' && file.size > LIMITS.imageSourceBytes) return `${file.name} is over ${mb(LIMITS.imageSourceBytes)}`
  if (kind === 'audio' && file.size > LIMITS.audioBytes) return `${file.name}: audio must be under ${mb(LIMITS.audioBytes)}`
  if (kind === 'video' && file.size > LIMITS.videoSourceBytes) return `${file.name} is over ${mb(LIMITS.videoSourceBytes)}`
  return null
}

/** Downscale + re-encode images to WebP (JPEG where WebP can't be written) to keep storage tiny. GIFs pass through. */
export async function compressImage(file: File, maxPx = LIMITS.imageMaxPx, quality = 0.85): Promise<Blob> {
  if (file.type === 'image/gif') return file
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height))
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close()
    const encode = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, quality))
    let blob = await encode('image/webp')
    if (blob?.type !== 'image/webp') {
      // Safari and the iPhone app can't write WebP and hand back a huge PNG instead. JPEG has no transparency, so put white behind it.
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, w, h)
      blob = await encode('image/jpeg')
    }
    if (!blob) return file
    return blob.size < file.size ? blob : file
  } catch {
    return file
  }
}

function extFor(mime: string, fallbackName: string): string {
  const map: Record<string, string> = {
    'image/webp': 'webp',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/quicktime': 'mov',
    'video/webm': 'webm',
    'audio/mpeg': 'mp3',
    'audio/mp4': 'm4a',
    'audio/x-m4a': 'm4a',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/webm': 'webm',
    'audio/ogg': 'ogg',
  }
  return map[mime] ?? fallbackName.split('.').pop()?.toLowerCase() ?? 'bin'
}

/** Upload a file to media/<user>/<activity>/<uuid>.<ext>; returns storage path and mime. */
export async function uploadActivityFile(userId: string, activityId: string, file: File) {
  const kind = kindOf(file)!
  const body: Blob = kind === 'image' ? await compressImage(file) : file
  if (kind === 'video' && body.size > LIMITS.videoBytes) throw new Error(`${file.name} is too large to upload. Trim it shorter and try again.`)
  const mime = body.type || file.type
  const path = `${userId}/${activityId}/${crypto.randomUUID()}.${extFor(mime, file.name)}`
  const { error } = await supabase.storage.from('media').upload(path, body, { contentType: mime, cacheControl: '31536000' })
  if (error) throw error
  return { path, mime, kind }
}

/** Accepts a File or a Blob (e.g. a cropped JPEG from AvatarCropper). */
export async function uploadAvatar(userId: string, input: File | Blob) {
  const file = input instanceof File ? input : new File([input], 'avatar.jpg', { type: input.type || 'image/jpeg' })
  const body = await compressImage(file, 512, 0.85)
  const path = `${userId}/${crypto.randomUUID()}.${extFor(body.type || file.type, file.name)}`
  const { error } = await supabase.storage.from('avatars').upload(path, body, { contentType: body.type || file.type })
  if (error) throw error
  return path
}

// --- Signed URL batching for the private media bucket ---------------------------

const SIGN_TTL = 60 * 60 // seconds
const cache = new Map<string, { url: string; expires: number }>()
let pending = new Map<string, ((url: string | null) => void)[]>()
let scheduled = false

async function flush() {
  scheduled = false
  const batch = pending
  pending = new Map()
  const paths = [...batch.keys()]
  if (!paths.length) return
  const { data } = await supabase.storage.from('media').createSignedUrls(paths, SIGN_TTL)
  const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]))
  for (const p of paths) {
    const url = byPath.get(p) ?? null
    if (url) cache.set(p, { url, expires: Date.now() + (SIGN_TTL - 300) * 1000 })
    batch.get(p)!.forEach((cb) => cb(url))
  }
}

export function signedUrl(path: string): Promise<string | null> {
  const hit = cache.get(path)
  if (hit && hit.expires > Date.now()) return Promise.resolve(hit.url)
  return new Promise((resolve) => {
    const list = pending.get(path) ?? []
    list.push(resolve)
    pending.set(path, list)
    if (!scheduled) {
      scheduled = true
      setTimeout(flush, 10)
    }
  })
}

export function cachedSignedUrl(path: string): string | null {
  const hit = cache.get(path)
  return hit && hit.expires > Date.now() ? hit.url : null
}
