import { useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchMyFollows } from './api'
import { useMe } from './auth'
import type { FollowStatus } from './types'

export function useFollowStatus(otherId: string): FollowStatus | undefined {
  const me = useMe()
  const q = useQuery({ queryKey: ['myFollows', me.id], queryFn: () => fetchMyFollows(me.id) })
  if (!q.data) return undefined
  return q.data[otherId] ?? 'none'
}

export async function invalidateFollows(qc: ReturnType<typeof useQueryClient>) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: ['myFollows'] }),
    qc.invalidateQueries({ queryKey: ['following'] }),
    qc.invalidateQueries({ queryKey: ['followCounts'] }),
    qc.invalidateQueries({ queryKey: ['notifications'] }),
  ])
  void qc.invalidateQueries({ queryKey: ['activities'] })
  void qc.invalidateQueries({ queryKey: ['stats'] })
  void qc.invalidateQueries({ queryKey: ['activity'] })
}
