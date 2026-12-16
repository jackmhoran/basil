import { Layers } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Activity } from '../lib/types'
import { MediaTile } from './Media'

/** Instagram-style grid: one tile per activity (its first media item). */
export function Gallery({ items }: { items: Activity[] }) {
  return (
    <div className="grid grid-cols-3 gap-1.5 px-3 pb-4">
      {items.map((a) => {
        const m = a.media[0]
        if (!m) return null
        return (
          <Link key={a.id} to={`/a/${a.id}`} className="relative block aspect-square overflow-hidden rounded-tile bg-stone-200">
            <MediaTile media={m} className="h-full w-full" />
            {a.media.length > 1 && (
              <span className="absolute top-1.5 right-1.5 rounded bg-black/50 p-0.5 text-white">
                <Layers className="h-3.5 w-3.5" />
              </span>
            )}
            <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-1.5 pt-4 pb-1 text-[10px] font-medium text-white">
              {a.title || 'Untitled'}
            </span>
          </Link>
        )
      })}
    </div>
  )
}
