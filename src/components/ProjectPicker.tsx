import { useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { FolderPlus } from 'lucide-react'
import { useState } from 'react'
import { createProject } from '../lib/api'
import { useMyProjects } from '../lib/queries'
import { useMe } from '../lib/auth'
import type { Project } from '../lib/types'
import { TypeMark } from './brand'
import { Spinner } from './ui'

/**
 * Pick one of your projects (most recently worked on first), none, or make a new one inline.
 * Picking a project that has a type calls onType so the session's type follows the project.
 */
export function ProjectPicker({
  value,
  onChange,
  typeId,
  onType,
  className,
}: {
  value: string | null
  onChange: (id: string | null) => void
  typeId: string
  onType?: (typeId: string) => void
  className?: string
}) {
  const me = useMe()
  const qc = useQueryClient()
  const projects = useMyProjects()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function pick(p: Pick<Project, 'id' | 'type_id'> | null) {
    onChange(p?.id ?? null)
    if (p?.type_id && p.type_id !== typeId) onType?.(p.type_id)
  }

  async function create() {
    if (!name.trim()) return
    setBusy(true)
    setError(null)
    try {
      const p = await createProject(me.id, name, typeId)
      await qc.invalidateQueries({ queryKey: ['projects', me.id] })
      pick(p)
      setAdding(false)
      setName('')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const list = projects.data ?? []
  return (
    <div className={className}>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
        <button type="button" onClick={() => pick(null)} className={clsx(value === null ? 'chip-on' : 'chip-off')}>
          No project
        </button>
        {list.map((p) => (
          <button key={p.id} type="button" onClick={() => pick(p)} className={clsx(value === p.id ? 'chip-on' : 'chip-off', 'max-w-56')}>
            {p.type_id && <TypeMark typeId={p.type_id} />}
            <span className="truncate">{p.name}</span>
          </button>
        ))}
        <button type="button" onClick={() => setAdding(true)} className="chip-off text-basil-700">
          <FolderPlus className="h-4 w-4" /> New project
        </button>
      </div>
      {adding && (
        <div className="mt-2 flex gap-2">
          <input
            autoFocus
            className="input"
            placeholder="Name it: an album, a novel, a mural…"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void create()
              }
              if (e.key === 'Escape') setAdding(false)
            }}
          />
          <button type="button" className="btn-primary shrink-0" disabled={busy || !name.trim()} onClick={create}>
            {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Create'}
          </button>
        </div>
      )}
      {error && <p className="mt-1.5 text-sm text-red-600">{error}</p>}
    </div>
  )
}
