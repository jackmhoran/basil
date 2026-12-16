import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FollowButton } from '../components/FollowButton'
import { Avatar, displayName, ErrorNote, PageSpinner } from '../components/ui'
import { searchProfiles } from '../lib/api'
import { useMe } from '../lib/auth'

export function People() {
  const me = useMe()
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  useEffect(() => {
    const id = setTimeout(() => setDebounced(q), 250)
    return () => clearTimeout(id)
  }, [q])

  const people = useQuery({ queryKey: ['people', debounced], queryFn: () => searchProfiles(debounced) })

  return (
    <div className="p-4">
      <div className="relative mb-4">
        <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <input className="input pl-10" placeholder="Find people by name or @username" value={q} onChange={(e) => setQ(e.target.value)} autoCapitalize="none" />
      </div>
      {people.isPending && <PageSpinner />}
      <ErrorNote error={people.error} />
      <ul className="card divide-y divide-stone-200/70 overflow-hidden empty:hidden">
        {people.data
          ?.filter((p) => p.id !== me.id)
          .map((p) => {
            return (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar profile={p} link />
                <Link to={`/u/${p.username}`} className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{displayName(p)}</div>
                  <div className="truncate text-sm text-stone-500">@{p.username}</div>
                </Link>
                <FollowButton profile={p} />
              </li>
            )
          })}
      </ul>
    </div>
  )
}
