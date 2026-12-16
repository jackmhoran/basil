import { useQuery } from '@tanstack/react-query'
import { Sprout } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ActivityCard } from '../components/ActivityCard'
import { Empty, ErrorNote, LoadMore, PageSpinner } from '../components/ui'
import { WeekCard } from '../components/WeekCard'
import { fetchFollowingIds } from '../lib/api'
import { useMe } from '../lib/auth'
import { useActivityList } from '../lib/queries'

export function Feed() {
  const me = useMe()
  const following = useQuery({ queryKey: ['following', me.id], queryFn: () => fetchFollowingIds(me.id) })
  const userIds = following.data ? [me.id, ...following.data] : undefined
  const list = useActivityList(['feed', me.id], { userIds }, !!userIds)

  return (
    <div className="space-y-2.5 px-3 pt-1 pb-4">
      <WeekCard />
      {(following.isPending || list.isPending) && <PageSpinner />}
      <ErrorNote error={following.error ?? list.error} />
      {list.isSuccess && list.items.length === 0 && (
        <Empty icon={<Sprout className="h-7 w-7" />} title="Your feed is empty">
          <Link to="/record" className="font-semibold text-ink underline decoration-basil-400 decoration-2 underline-offset-4">
            Record a session
          </Link>{' '}
          or{' '}
          <Link to="/people" className="font-semibold text-ink underline decoration-basil-400 decoration-2 underline-offset-4">
            follow some people
          </Link>
          .
        </Empty>
      )}
      {list.items.map((a) => (
        <ActivityCard key={a.id} activity={a} />
      ))}
      <LoadMore hasNext={!!list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()} />
    </div>
  )
}
