import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { fetchActivities, fetchProjects, fetchTags, fetchTypes, fetchUnreadCount, PAGE_SIZE, type ActivityFilter } from './api'
import { useMe } from './auth'
import type { ActivityType, Tag } from './types'

export function useTypes() {
  const q = useQuery({ queryKey: ['types'], queryFn: fetchTypes, staleTime: Infinity })
  const byId = useMemo(() => new Map<string, ActivityType>((q.data ?? []).map((t) => [t.id, t])), [q.data])
  return { types: q.data ?? [], byId }
}

export function useTags() {
  const q = useQuery({ queryKey: ['tags'], queryFn: fetchTags, staleTime: 5 * 60_000 })
  const byId = useMemo(() => new Map<number, Tag>((q.data ?? []).map((t) => [t.id, t])), [q.data])
  return { tags: q.data ?? [], byId }
}

export function useActivityList(key: unknown[], filter: ActivityFilter, enabled = true) {
  const q = useInfiniteQuery({
    queryKey: ['activities', ...key, filter],
    queryFn: ({ pageParam }) => fetchActivities(filter, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last.length === PAGE_SIZE ? all.length : undefined),
    enabled,
  })
  const items = useMemo(() => q.data?.pages.flat() ?? [], [q.data])
  return { ...q, items }
}

export function useUnreadCount() {
  const me = useMe()
  return useQuery({
    queryKey: ['notifications', 'unread', me.id],
    queryFn: () => fetchUnreadCount(me.id),
    refetchInterval: 30_000,
  })
}

export function useMyProjects() {
  const me = useMe()
  return useQuery({ queryKey: ['projects', me.id], queryFn: () => fetchProjects(me.id) })
}
