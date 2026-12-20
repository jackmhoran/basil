import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { Flame, Folder, FolderOpen, Images, Lock, SearchX, Settings, Sprout } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ActivityCard } from '../components/ActivityCard'
import { FilterBar, type Filters } from '../components/FilterBar'
import { Gallery } from '../components/Gallery'
import { Heatmap } from '../components/Heatmap'
import { BestTiles, PeriodHero, RhythmCard, TopTagsCard, TypeBreakdownCard } from '../components/ProgressStats'
import { WeeklyChart } from '../components/WeeklyChart'
import { BackButton } from '../components/BackButton'
import { FollowButton } from '../components/FollowButton'
import { useFollowStatus } from '../lib/follows'
import { ShareButton } from '../components/Share'
import { ProjectCard } from '../components/ProjectBits'
import { SafetyMenu } from '../components/SafetyMenu'
import { Avatar, Empty, ErrorNote, LoadMore, PageSpinner } from '../components/ui'
import { fetchFollowCounts, fetchProfileByUsername, fetchProjects, fetchStatRows } from '../lib/api'
import { useMe } from '../lib/auth'
import { useActivityList } from '../lib/queries'
import { addDays, computeStreaks, dayKey, weekKey } from '../lib/time'
import type { Profile as P, StatRow } from '../lib/types'

type View = 'progress' | 'activities' | 'projects' | 'gallery'

export function Profile() {
  const { username } = useParams()
  const q = useQuery({ queryKey: ['profile', 'username', username], queryFn: () => fetchProfileByUsername(username!) })
  if (q.isPending) return <PageSpinner />
  if (q.error) return <ErrorNote error={q.error} />
  if (!q.data) return <Empty icon={<SearchX className="h-7 w-7" />} title={`No one called @${username}`} />
  return <ProfileView key={q.data.id} profile={q.data} />
}

function ProfileView({ profile }: { profile: P }) {
  const me = useMe()
  const status = useFollowStatus(profile.id)
  if (profile.id !== me.id && profile.is_private && status !== 'accepted') {
    if (status === undefined) return <PageSpinner />
    return (
      <div>
        <Header profile={profile} isMe={false} locked />
        <div className="px-3 pt-3">
          <div className="card flex flex-col items-center px-6 py-10 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-paper text-stone-600">
              <Lock className="h-6 w-6" />
            </div>
            <p className="text-lg font-semibold">This account is private</p>
            <p className="mt-1 max-w-64 text-sm text-stone-500">
              {status === 'pending'
                ? `Request sent. You’ll see ${profile.display_name || '@' + profile.username}’s sessions once they accept.`
                : `Follow @${profile.username} to see their sessions and progress.`}
            </p>
            <FollowButton profile={profile} className="mt-5 min-w-32" />
          </div>
        </div>
      </div>
    )
  }
  return <ProfileContent profile={profile} />
}

function ProfileContent({ profile }: { profile: P }) {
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
      <Header profile={profile} isMe={profile.id === me.id} />

      <div role="tablist" className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 mt-2 flex border-b border-stone-200 bg-paper/85 px-4 backdrop-blur-xl backdrop-saturate-150">
        {(['progress', 'activities', 'projects', 'gallery'] as const).map((v) => (
          <button
            key={v}
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={clsx(
              '-mb-px min-w-0 flex-1 border-b-2 py-3 text-[15px] font-semibold whitespace-nowrap capitalize transition-colors',
              view === v ? 'border-ink text-ink' : 'border-transparent text-stone-400 hover:text-stone-600',
            )}
          >
            {v}
          </button>
        ))}
      </div>

      {view === 'progress' && (
        <div className="space-y-3 px-3 pt-3 pb-4">
          <div className="px-1">
            <FilterBar value={{ ...filters, q: '' }} onChange={setFilters} typeIds={usedTypes} />
          </div>
          {stats.isPending ? (
            <PageSpinner />
          ) : (
            <Progress rows={stats.data ?? []} tz={tz} filters={filters} setFilters={setFilters} streaks={streaks} />
          )}
        </div>
      )}
      {view === 'activities' && <ActivitiesTab profile={profile} filters={filters} setFilters={setFilters} usedTypes={usedTypes} />}
      {view === 'projects' && <ProjectsTab profile={profile} isMe={profile.id === me.id} />}
      {view === 'gallery' && <GalleryTab profile={profile} />}
    </div>
  )
}

function Header({ profile, isMe, locked = false }: { profile: P; isMe: boolean; locked?: boolean }) {
  const counts = useQuery({ queryKey: ['followCounts', profile.id], queryFn: () => fetchFollowCounts(profile.id) })
  const name = profile.display_name || profile.username

  return (
    <div className="px-4 pt-2 pb-1">
      {!isMe && (
        <div className="mb-1 flex items-center justify-between">
          <BackButton />
          <SafetyMenu kind="profile" targetId={profile.id} person={profile} className="icon-btn -mr-2" />
        </div>
      )}
      <div className="flex items-center gap-3">
        <Avatar profile={profile} size={48} />
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-1.5 font-sans text-xl leading-tight font-semibold tracking-[-0.025em]">
            <span className="truncate">{name}</span>
            {profile.is_private && <Lock className="h-3.5 w-3.5 shrink-0 text-stone-400" aria-label="Private account" />}
          </h1>
          <p className="truncate font-mono text-[11px] text-stone-500">@{profile.username}</p>
          <p className="text-xs text-stone-500">
            <b className="font-semibold text-ink tabular-nums">{counts.data?.followers ?? '–'}</b> followers ·{' '}
            <b className="font-semibold text-ink tabular-nums">{counts.data?.following ?? '–'}</b> following
          </p>
        </div>
        <ShareButton path={`/u/${profile.username}`} title={`${name} on Basil`} text={`Follow ${name} on Basil`} className="icon-btn bg-surface shadow-card" />
        {isMe ? (
          <Link to="/settings" className="icon-btn bg-surface shadow-card" aria-label="Edit profile">
            <Settings className="h-[18px] w-[18px]" />
          </Link>
        ) : (
          !locked && <FollowButton profile={profile} />
        )}
      </div>
      {profile.bio && !locked && <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-stone-600">{profile.bio}</p>}
    </div>
  )
}

const WEEKDAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** Day streak + this week's days, and week streak + recent weeks. Always over all activity, not the filter. */
function StreakTiles({ rows, tz, streaks }: { rows: StatRow[]; tz: string; streaks: ReturnType<typeof computeStreaks> }) {
  const today = dayKey(new Date(), tz)
  const monday = weekKey(today)
  const { days, weeks } = useMemo(() => {
    const days = new Set<string>()
    const weeks = new Map<string, number>()
    for (const r of rows) {
      const d = dayKey(r.started_at, tz)
      days.add(d)
      weeks.set(weekKey(d), (weeks.get(weekKey(d)) ?? 0) + r.duration_seconds)
    }
    return { days, weeks }
  }, [rows, tz])
  const recent = Array.from({ length: 8 }, (_, i) => weeks.get(addDays(monday, -7 * (7 - i))) ?? 0)
  const maxWeek = Math.max(1, ...recent)

  return (
    <>
      <div className="card p-4">
        <div className="flex items-center gap-1.5">
          <span className="display text-[40px] leading-none">{streaks.daily}</span>
          <Flame className={clsx('h-5 w-5', streaks.daily ? 'text-ember-500' : 'text-stone-300', streaks.activeToday && 'fill-ember-400')} />
        </div>
        <div className="mt-1 text-xs text-stone-500">day streak</div>
        <div className="mt-3 flex gap-1">
          {WEEKDAY_LETTERS.map((l, i) => {
            const key = addDays(monday, i)
            const on = days.has(key)
            return (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span
                  className={clsx(
                    'h-1.5 w-full rounded-full',
                    on ? 'bg-ember-500' : key === today ? 'bg-ember-100' : key > today ? 'bg-stone-100' : 'bg-stone-200',
                  )}
                />
                <span className={clsx('text-[9px] font-medium', key === today ? 'text-ink' : 'text-stone-400')}>{l}</span>
              </div>
            )
          })}
        </div>
      </div>
      <div className="card p-4">
        <span className="display text-[40px] leading-none">{streaks.weekly}</span>
        <div className="mt-1 text-xs text-stone-500">{streaks.weekly === 1 ? 'week in a row' : 'weeks in a row'}</div>
        <div className="mt-3 flex h-[26px] items-end gap-[3px]">
          {recent.map((sec, i) => (
            <span
              key={i}
              className={clsx('flex-1 rounded-[3px]', i === recent.length - 1 ? 'bg-ink' : 'bg-stone-200')}
              style={{ height: `${Math.max(8, (sec / maxWeek) * 100)}%` }}
            />
          ))}
        </div>
      </div>
    </>
  )
}

function Progress({
  rows,
  tz,
  filters,
  setFilters,
  streaks,
}: {
  rows: StatRow[]
  tz: string
  filters: Filters
  setFilters: (f: Filters) => void
  streaks: ReturnType<typeof computeStreaks>
}) {
  const filtered = useMemo(
    () =>
      rows.filter(
        (r) => (!filters.typeId || r.type_id === filters.typeId) && (!filters.tagId || r.activity_tags.some((t) => t.tag_id === filters.tagId)),
      ),
    [rows, filters.typeId, filters.tagId],
  )
  const { perDay, perWeek } = useMemo(() => {
    const perDay = new Map<string, number>()
    const perWeek = new Map<string, number>()
    for (const r of filtered) {
      const d = dayKey(r.started_at, tz)
      perDay.set(d, (perDay.get(d) ?? 0) + r.duration_seconds)
      const w = weekKey(d)
      perWeek.set(w, (perWeek.get(w) ?? 0) + r.duration_seconds)
    }
    return { perDay, perWeek }
  }, [filtered, tz])
  const thisWeek = weekKey(dayKey(new Date(), tz))

  if (rows.length === 0) return <Empty icon={<Sprout className="h-7 w-7" />} title="No activity yet">Record a session to start the streak.</Empty>
  if (filtered.length === 0) return <Empty icon={<SearchX className="h-7 w-7" />} title="No sessions match these filters" />

  return (
    <div className="grid grid-cols-2 gap-2">
      <PeriodHero rows={filtered} tz={tz} className="col-span-2" />
      <StreakTiles rows={rows} tz={tz} streaks={streaks} />
      <section className="card col-span-2 p-4">
        <Heatmap perDay={perDay} tz={tz} />
      </section>
      <section className="card col-span-2 p-4">
        <WeeklyChart perWeek={perWeek} thisWeek={thisWeek} />
      </section>
      {!filters.typeId && <TypeBreakdownCard rows={filtered} onPick={(typeId) => setFilters({ ...filters, typeId, tagId: null })} />}
      <RhythmCard rows={filtered} tz={tz} />
      {!filters.tagId && <TopTagsCard rows={filtered} onPick={(typeId, tagId) => setFilters({ ...filters, typeId, tagId })} />}
      <BestTiles rows={filtered} tz={tz} />
    </div>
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
    <div className="space-y-3 px-3 pt-1 pb-4">
      <div className="px-1">
        <FilterBar value={filters} onChange={setFilters} search typeIds={usedTypes} />
      </div>
      {list.isPending && <PageSpinner />}
      <ErrorNote error={list.error} />
      {list.isSuccess && list.items.length === 0 && <Empty icon={<FolderOpen className="h-7 w-7" />} title="Nothing here" />}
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
      {list.isSuccess && list.items.length === 0 && <Empty icon={<Images className="h-7 w-7" />} title="No media yet">Photos, video and audio from activities show up here.</Empty>}
      <Gallery items={list.items} />
      <LoadMore hasNext={!!list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()} />
    </div>
  )
}

function ProjectsTab({ profile, isMe }: { profile: P; isMe: boolean }) {
  const q = useQuery({ queryKey: ['projects', profile.id], queryFn: () => fetchProjects(profile.id) })
  return (
    <div className="space-y-2 px-3 pt-3 pb-4">
      {q.isPending && <PageSpinner />}
      <ErrorNote error={q.error} />
      {q.isSuccess && q.data.length === 0 && (
        <Empty icon={<Folder className="h-7 w-7" />} title="No projects yet">
          {isMe
            ? 'Name what you’re working on (an album, a novel, a mural) when you log or record a session, and it shows up here.'
            : 'Projects show up here once they file a session under one.'}
        </Empty>
      )}
      {q.data?.map((p) => (
        <ProjectCard key={p.id} project={p} />
      ))}
    </div>
  )
}
