// On-device video trimming, cropping and compression (WebCodecs via Mediabunny).
// Loaded lazily: only pulled in when someone attaches a video.
import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  canEncodeAudio,
  canEncodeVideo,
  Conversion,
  ConversionCanceledError,
  Input,
  Mp4OutputFormat,
  Output,
} from 'mediabunny'
import { LIMITS, VIDEO_MAX_SECONDS } from './media'

export const VIDEO_LIMITS = {
  /** Longest side of the output, in pixels (720p-class). */
  maxLongSide: 1280,
  /** Longest clip after trimming, in seconds. */
  maxClipSeconds: VIDEO_MAX_SECONDS,
  /** Aim to stay under this so uploads fit the 25 MB storage cap with headroom. */
  targetBytes: 20 * 1024 * 1024,
  /** Hard cap, matches the media bucket limit. */
  maxBytes: LIMITS.videoBytes,
  /** Video bitrate for a full 1280x720 frame; scaled down for smaller frames. */
  baseBitrate: 2_500_000,
  minBitrate: 500_000,
  audioBitrate: 96_000,
}

export interface Crop {
  left: number
  top: number
  width: number
  height: number
}

export interface VideoEdit {
  start: number
  end: number
  /** In displayed-frame pixels (after the phone's rotation is applied). Null = full frame. */
  crop: Crop | null
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)

/** Output size for a source/crop size, capped at maxLongSide and rounded to even numbers (H.264 needs that). */
export function outputSize(width: number, height: number) {
  const scale = Math.min(1, VIDEO_LIMITS.maxLongSide / Math.max(width, height))
  return { width: even(width * scale), height: even(height * scale) }
}

/** Bitrate scaled to frame area, and lowered for long clips so the file stays under targetBytes. */
export function chooseBitrate(width: number, height: number, seconds: number) {
  const L = VIDEO_LIMITS
  const byArea = L.baseBitrate * Math.min(1, (width * height) / (1280 * 720))
  const byBudget = (L.targetBytes * 8) / Math.max(1, seconds) - L.audioBitrate
  return Math.round(Math.max(L.minBitrate, Math.min(byArea, byBudget)))
}

export function estimateBytes(width: number, height: number, seconds: number) {
  const out = outputSize(width, height)
  return ((chooseBitrate(out.width, out.height, seconds) + VIDEO_LIMITS.audioBitrate) * seconds) / 8
}

/** Can this browser re-encode video? (Needs WebCodecs H.264 encoding.) */
export async function canCompressVideo(): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined') return false
  try {
    return await canEncodeVideo('avc', { width: 1280, height: 720 })
  } catch {
    return false
  }
}

let aacReady: Promise<void> | null = null
function ensureAac() {
  aacReady ??= (async () => {
    if (!(await canEncodeAudio('aac'))) {
      const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
      registerAacEncoder()
    }
  })()
  return aacReady
}

export class VideoCanceled extends Error {}

/**
 * Trim, crop, downscale and re-encode a video to a small H.264/AAC MP4.
 * `sourceWidth/Height` are the displayed dimensions (what <video>.videoWidth/Height report).
 */
export async function compressVideo(
  file: File,
  edit: VideoEdit,
  sourceWidth: number,
  sourceHeight: number,
  onProgress: (p: number) => void,
  signal?: AbortSignal,
): Promise<File> {
  await ensureAac()
  const frameW = edit.crop?.width ?? sourceWidth
  const frameH = edit.crop?.height ?? sourceHeight
  const out = outputSize(frameW, frameH)
  const seconds = edit.end - edit.start

  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) })
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })

  try {
    const conversion = await Conversion.init({
      input,
      output,
      trim: { start: edit.start, end: edit.end },
      video: {
        codec: 'avc',
        crop: edit.crop ?? undefined,
        width: out.width,
        height: out.height,
        fit: 'fill',
        bitrate: chooseBitrate(out.width, out.height, seconds),
        forceTranscode: true,
      },
      audio: {
        codec: 'aac',
        bitrate: VIDEO_LIMITS.audioBitrate,
        numberOfChannels: 2,
        forceTranscode: true,
      },
    })
    if (!conversion.isValid) {
      const reasons = conversion.discardedTracks.map((d) => `${d.track.type}: ${d.reason}`).join(', ')
      throw new Error(`This video can't be converted in your browser (${reasons}).`)
    }
    conversion.onProgress = onProgress
    const abort = () => void conversion.cancel()
    signal?.addEventListener('abort', abort)
    try {
      await conversion.execute()
    } finally {
      signal?.removeEventListener('abort', abort)
    }
  } catch (e) {
    if (e instanceof ConversionCanceledError || signal?.aborted) throw new VideoCanceled('Canceled')
    throw e
  } finally {
    input.dispose()
  }

  const buffer = output.target.buffer
  if (!buffer) throw new Error('Video conversion produced no output')
  if (buffer.byteLength > VIDEO_LIMITS.maxBytes) {
    throw new Error('Even compressed, this clip is over 25 MB. Try trimming it shorter.')
  }
  const name = file.name.replace(/\.[^.]+$/, '') + '.mp4'
  return new File([buffer], name, { type: 'video/mp4' })
}
