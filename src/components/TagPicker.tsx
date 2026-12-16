import { useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { createTag } from '../lib/api'
import { useMe } from '../lib/auth'
import { useTags } from '../lib/queries'
import { Chip } from './FilterBar'

export function TagPicker({ typeId, value, onChange }: { typeId: string; value: number[]; onChange: (ids: number[]) => void }) {
  const me = useMe()
  const qc = useQueryClient()
  const { tags } = useTags()
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const typeTags = tags.filter((t) => t.type_id === typeId)

  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])

  async function add() {
    const name = draft.trim().toLowerCase()
    if (!name) return
    const existing = typeTags.find((t) => t.name === name)
    if (existing) {
      if (!value.includes(existing.id)) onChange([...value, existing.id])
      setDraft('')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const tag = await createTag(typeId, name, me.id)
      await qc.invalidateQueries({ queryKey: ['tags'] })
      onChange([...value, tag.id])
      setDraft('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not add tag')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {typeTags.map((t) => (
          <Chip key={t.id} small active={value.includes(t.id)} onClick={() => toggle(t.id)}>
            #{t.name}
          </Chip>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          className="input py-2 text-sm"
          placeholder="New tag"
          value={draft}
          maxLength={30}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void add()
            }
          }}
        />
        <button type="button" className="btn-secondary h-10 w-10 shrink-0 px-0" aria-label="Add tag" onClick={add} disabled={busy || !draft.trim()}>
          <Plus className="h-4 w-4" />
        </button>
      </div>
      {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
    </div>
  )
}
