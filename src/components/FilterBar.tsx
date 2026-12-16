import clsx from 'clsx'
import { Search, X } from 'lucide-react'
import { useTags, useTypes } from '../lib/queries'
import { TypeMark } from './brand'

export interface Filters {
  typeId: string | null
  tagId: number | null
  q: string
}

export const emptyFilters: Filters = { typeId: null, tagId: null, q: '' }

export function FilterBar({
  value,
  onChange,
  search = false,
  typeIds,
}: {
  value: Filters
  onChange: (f: Filters) => void
  search?: boolean
  /** Only offer these types (e.g. types a user has actually used). */
  typeIds?: Set<string>
}) {
  const { types } = useTypes()
  const { tags } = useTags()
  const shownTypes = typeIds ? types.filter((t) => typeIds.has(t.id)) : types
  const typeTags = value.typeId ? tags.filter((t) => t.type_id === value.typeId) : []

  return (
    <div className="space-y-2">
      {search && (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            className="input pl-10"
            placeholder="Search your sessions"
            value={value.q}
            onChange={(e) => onChange({ ...value, q: e.target.value })}
          />
          {value.q && (
            <button aria-label="Clear search" className="absolute top-1/2 right-4 -translate-y-1/2 text-stone-400" onClick={() => onChange({ ...value, q: '' })}>
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        <Chip active={!value.typeId} onClick={() => onChange({ ...value, typeId: null, tagId: null })}>
          All
        </Chip>
        {shownTypes.map((t) => (
          <Chip
            key={t.id}
            active={value.typeId === t.id}
            onClick={() => onChange({ ...value, typeId: value.typeId === t.id ? null : t.id, tagId: null })}
          >
            <TypeMark typeId={t.id} />
            {t.name}
          </Chip>
        ))}
      </div>
      {typeTags.length > 0 && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {typeTags.map((t) => (
            <Chip key={t.id} small active={value.tagId === t.id} onClick={() => onChange({ ...value, tagId: value.tagId === t.id ? null : t.id })}>
              #{t.name}
            </Chip>
          ))}
        </div>
      )}
    </div>
  )
}

export function Chip({ active, small, onClick, children }: { active: boolean; small?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(active ? 'chip-on' : 'chip-off', small && 'h-7 px-3 text-xs')}
    >
      {children}
    </button>
  )
}
