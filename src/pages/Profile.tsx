import { useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { Flame, Settings } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ActivityCard } from '../components/ActivityCard'
import { FilterBar, type Filters } from '../components/FilterBar'
import { Gallery } from '../components/Gallery'
import { Heatmap } from '../components/Heatmap'
import { WeeklyChart } from '../components/WeeklyChart'
import { Avatar, Empty, ErrorNote, LoadMore, PageSpinner } from '../components/ui'
import { fetchFollowCounts, fetchFollowingIds, fetchProfileByUsername, fetchStatRows, setFollow } from '../lib/api'
import { useMe } from '../lib/auth'
import { useActivityList, useTypes } from '../lib/queries'
import { computeStreaks, dayKey, formatDuration, weekKey } from '../lib/time'
import type { Profile as P, StatRow } from '../lib/types'

type View = 'progress' | 'activities' | 'gallery'

export function Profile() {
  const { username } = useParams()
  const q = useQuery({ queryKey: ['profile', 'username', username], queryFn: () => fetchProfileByUsername(username!) })
  if (q.isPending) return <PageSpinner />
  if (q.error) return <ErrorNote error={q.error} />
  if (!q.data) return <Empty icon="🔎" title={`No one called @${username}`} />
  return <ProfileView key={q.data.id} profile={q.data} />
}

function ProfileView({ profile }: { profile: P }) {
  const me = useMe()
  const [params, setParams] = useSearchParams()
  const view = (params.get('view') as View) || 'progress'
  const filters: Filters = {
    typeId: params.get('type'),
    tagId: params.get('tag') ? Number(params.get('tag')) : null,
    q: params.get('q') ?? '',
  }
  const setFilters = (f: Filters) => {
    const next = new URLSearchParams(params)
    const put = (k: string, v: string | number | null) => (v ? next.set(k, String(v)) : next.delete(k))
    put('type', f.typeId)
    put('tag', f.tagId)
    put('q', f.q)
    setParams(next, { replace: true })
  }
  const setView = (v: View) => {
    const next = new URLSearchParams(params)
    next.set('view', v)
    setParams(next, { replace: true })
  }

  const stats = useQuery({ queryKey: ['stats', profile.id], queryFn: () => fetchStatRows(profile.id) })
  const tz = profile.timezone || 'UTC'
  const streaks = useMemo(() => computeStreaks(new Set((stats.data ?? []).map((r) => dayKey(r.started_at, tz))), tz), [stats.data, tz])
  const usedTypes = useMemo(() => new Set((stats.data ?? []).map((r) => r.type_id)), [stats.data])

  return (
    <div>
      <Header profile={profile} isMe={profile.id === me.id} streaks={streaks} totalSeconds={(stats.data ?? []).reduce((s, r) => s + r.duration_seconds, 0)} />

      <div className="sticky top-14 z-10 flex border-b border-stone-200 bg-stone-50/95 backdrop-blur">
        {(['progress', 'activities', 'gallery'] as const).map((v) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={clsx(
              'flex-1 border-b-2 py-3 text-sm font-semibold capitalize',
              view === v ? 'border-basil-600 text-basil-700' : 'border-transparent text-stone-500',
            )}
          >
            {v}
          </button>
        ))}
      </div>

      {view === 'progress' && (
        <div className="space-y-4 p-4">
          <FilterBar value={{ ...filters, q: '' }} onChange={setFilters} typeIds={usedTypes} />
          {stats.isPending ? <PageSpinner /> : <Progress rows={stats.data ?? []} tz={tz} filters={filters} />}
        </div>
      )}
      {view === 'activities' && <ActivitiesTab profile={profile} filters={filters} setFilters={setFilters} usedTypes={usedTypes} />}
      {view === 'gallery' && <GalleryTab profile={profile} />}
    </div>
  )
}

function Header({
  profile,
  isMe,
  streaks,
  totalSeconds,
}: {
  profile: P
  isMe: boolean
  streaks: ReturnType<typeof computeStreaks>
  totalSeconds: number
}) {
  const me = useMe()
  const qc = useQueryClient()
  const counts = useQuery({ queryKey: ['followCounts', profile.id], queryFn: () => fetchFollowCounts(profile.id) })
  const following = useQuery({ queryKey: ['following', me.id], queryFn: () => fetchFollowingIds(me.id) })
  const isFollowing = following.data?.includes(profile.id) ?? false
  const [busy, setBusy] = useState(false)

  async function toggleFollow() {
    setBusy(true)
    try {
      await setFollow(me.id, profile.id, !isFollowing)
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['following', me.id] }),
        qc.invalidateQueries({ queryKey: ['followCounts'] }),
        qc.invalidateQueries({ queryKey: ['activities', 'feed'] }),
      ])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bg-white px-4 pt-5 pb-4">
      <div className="flex items-start gap-4">
        <Avatar profile={profile} size={76} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold">{profile.display_name || profile.username}</h1>
          <p className="text-sm text-stone-500">@{profile.username}</p>
          <div className="mt-2 flex gap-4 text-sm">
            <span>
              <b>{counts.data?.followers ?? '–'}</b> <span className="text-stone-500">followers</span>
            </span>
            <span>
              <b>{counts.data?.following ?? '–'}</b> <span className="text-stone-500">following</span>
            </span>
          </div>
        </div>
        {isMe ? (
          <Link to="/settings" className="btn-secondary px-3 py-2" aria-label="Edit profile">
            <Settings className="h-4 w-4" />
          </Link>
        ) : (
          <button onClick={toggleFollow} disabled={busy || following.isPending} className={isFollowing ? 'btn-secondary' : 'btn-primary'}>
            {isFollowing ? 'Following' : 'Follow'}
          </button>
        )}
      </div>
      {profile.bio && <p className="mt-3 text-sm whitespace-pre-line text-stone-700">{profile.bio}</p>}
      <div className="mt-4 grid grid-cols-3 gap-2">
        <StreakTile label="Day streak" value={streaks.daily} hot={streaks.activeToday} />
        <StreakTile label="Week streak" value={streaks.weekly} hot={streaks.activeThisWeek} />
        <div className="rounded-xl bg-stone-50 p-2.5 ring-1 ring-stone-200">
          <div className="text-lg font-bold tabular-nums">
            {totalSeconds < 3600 ? `${Math.floor(totalSeconds / 60)}m` : `${Math.floor(totalSeconds / 3600)}h`}
          </div>
          <div className="text-[11px] text-stone-500">All-time</div>
        </div>
      </div>
    </div>
  )
}

function StreakTile({ label, value, hot }: { label: string; value: number; hot: boolean }) {
  return (
    <div className={clsx('rounded-xl p-2.5 ring-1', value > 0 ? 'bg-basil-50 ring-basil-200' : 'bg-stone-50 ring-stone-200')}>
      <div className="flex items-center gap-1 text-lg font-bold tabular-nums">
        <Flame className={clsx('h-4 w-4', value > 0 ? (hot ? 'fill-orange-400 text-orange-500' : 'text-orange-400') : 'text-stone-300')} />
        {value}
      </div>
      <div className="text-[11px] text-stone-500">{label}</div>
    </div>
  )
}

function Progress({ rows, tz, filters }: { rows: StatRow[]; tz: string; filters: Filters }) {
  const { byId } = useTypes()
  const filtered = rows.filter(
    (r) => (!filters.typeId || r.type_id === filters.typeId) && (!filters.tagId || r.activity_tags.some((t) => t.tag_id === filters.tagId)),
  )
  const { perDay, perWeek, byType } = useMemo(() => {
    const perDay = new Map<string, number>()
    const perWeek = new Map<string, number>()
    const byType = new Map<string, number>()
    for (const r of filtered) {
      const d = dayKey(r.started_at, tz)
      perDay.set(d, (perDay.get(d) ?? 0) + r.duration_seconds)
      const w = weekKey(d)
      perWeek.set(w, (perWeek.get(w) ?? 0) + r.duration_seconds)
      byType.set(r.type_id, (byType.get(r.type_id) ?? 0) + r.duration_seconds)
    }
    return { perDay, perWeek, byType }
  }, [filtered, tz])
  const thisWeek = weekKey(dayKey(new Date(), tz))
  const weekRows = filtered.filter((r) => weekKey(dayKey(r.started_at, tz)) === thisWeek)

  if (rows.length === 0) return <Empty icon="🌱" title="No activity yet">Record a session to start the streak.</Empty>

  return (
    <>
      <section className="card p-4">
        <Heatmap perDay={perDay} tz={tz} />
      </section>
      <section className="card p-4">
        <WeeklyChart perWeek={perWeek} thisWeek={thisWeek} />
        <p className="mt-3 text-xs text-stone-500">
          {weekRows.length} session{weekRows.length === 1 ? '' : 's'} this week
        </p>
      </section>
      {!filters.typeId && byType.size > 1 && (
        <section className="card p-4">
          <h3 className="mb-2 text-sm font-semibold">All-time by type</h3>
          <ul className="space-y-1.5">
            {[...byType.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([id, secs]) => (
                <li key={id} className="flex justify-between text-sm">
                  <span>
                    {byId.get(id)?.emoji} {byId.get(id)?.name}
                  </span>
                  <span className="font-medium tabular-nums">{formatDuration(secs)}</span>
                </li>
              ))}
          </ul>
        </section>
      )}
    </>
  )
}

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

function ActivitiesTab({
  profile,
  filters,
  setFilters,
  usedTypes,
}: {
  profile: P
  filters: Filters
  setFilters: (f: Filters) => void
  usedTypes: Set<string>
}) {
  const q = useDebounced(filters.q)
  const list = useActivityList(['profile', profile.id], { userIds: [profile.id], typeId: filters.typeId, tagId: filters.tagId, q })
  return (
    <div className="space-y-3 p-3">
      <FilterBar value={filters} onChange={setFilters} search typeIds={usedTypes} />
      {list.isPending && <PageSpinner />}
      <ErrorNote error={list.error} />
      {list.isSuccess && list.items.length === 0 && <Empty icon="🗂️" title="Nothing here" />}
      {list.items.map((a) => (
        <ActivityCard key={a.id} activity={a} />
      ))}
      <LoadMore hasNext={!!list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()} />
    </div>
  )
}

function GalleryTab({ profile }: { profile: P }) {
  const list = useActivityList(['gallery', profile.id], { userIds: [profile.id], mediaOnly: true })
  return (
    <div>
      {list.isPending && <PageSpinner />}
      <ErrorNote error={list.error} />
      {list.isSuccess && list.items.length === 0 && <Empty icon="🖼️" title="No media yet">Photos, video and audio from activities show up here.</Empty>}
      <Gallery items={list.items} />
      <LoadMore hasNext={!!list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()} />
    </div>
  )
}
