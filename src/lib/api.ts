import { disablePushForSignOut } from './push'
import { supabase } from './supabase'
import type { Activity, ActivityType, AppNotification, Comment, Media, Profile, ProfileLite, Project, ProjectSummary, StatRow, Tag, Visibility } from './types'

export const PAGE_SIZE = 15

const PROFILE_LITE = 'id,username,display_name,avatar_path,is_private'
const ACTIVITY_FIELDS = `id,user_id,type_id,title,description,started_at,duration_seconds,visibility,created_at,project_id,
project:projects(id,name,type_id),
profile:profiles!activities_user_id_fkey(${PROFILE_LITE}),
activity_tags(tag:tags(id,type_id,name)),
snaps(user_id),
comments(count)`
const MEDIA = 'id,activity_id,kind,path,mime,position,label'

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

function normalize(a: Activity): Activity {
  a.media = [...(a.media ?? [])].sort((x, y) => x.position - y.position)
  return a
}

// --- Reference data -------------------------------------------------------------

export async function fetchTypes(): Promise<ActivityType[]> {
  return check(await supabase.from('activity_types').select('*').order('sort'))
}

export async function fetchTags(): Promise<Tag[]> {
  return check(await supabase.from('tags').select('id,type_id,name').order('name'))
}

export async function createTag(typeId: string, name: string, userId: string): Promise<Tag> {
  const clean = name.trim().toLowerCase().slice(0, 30)
  const res = await supabase.from('tags').insert({ type_id: typeId, name: clean, created_by: userId }).select('id,type_id,name').single()
  if (!res.error) return res.data as Tag
  // Someone already made it: reuse.
  const existing = await supabase.from('tags').select('id,type_id,name').eq('type_id', typeId).ilike('name', clean).maybeSingle()
  if (existing.data) return existing.data as Tag
  throw new Error(res.error.message)
}

// --- Profiles & follows -----------------------------------------------------------

export async function fetchProfileById(id: string): Promise<Profile | null> {
  return check(await supabase.from('profiles').select('*').eq('id', id).maybeSingle())
}

export async function fetchProfileByUsername(username: string): Promise<Profile | null> {
  return check(await supabase.from('profiles').select('*').eq('username', username.toLowerCase()).maybeSingle())
}

export async function searchProfiles(q: string): Promise<ProfileLite[]> {
  const s = q.replace(/[,()%*\\]/g, '').trim()
  let query = supabase.from('profiles').select(PROFILE_LITE).order('username').limit(30)
  if (s) query = query.or(`username.ilike.%${s}%,display_name.ilike.%${s}%`)
  return check(await query)
}

export async function usernameAvailable(name: string): Promise<boolean> {
  return check(await supabase.rpc('username_available', { name })) as boolean
}

export async function updateProfile(id: string, patch: Partial<Pick<Profile, 'display_name' | 'bio' | 'avatar_path' | 'timezone' | 'username' | 'is_private'>>) {
  check(await supabase.from('profiles').update(patch).eq('id', id))
}

export async function fetchFollowingIds(userId: string): Promise<string[]> {
  const rows = check(await supabase.from('follows').select('following_id').eq('follower_id', userId).eq('status', 'accepted'))
  return (rows as { following_id: string }[]).map((r) => r.following_id)
}

/** Everyone I follow or have asked to follow: id → status. */
export async function fetchMyFollows(userId: string): Promise<Record<string, 'pending' | 'accepted'>> {
  const rows = check(await supabase.from('follows').select('following_id,status').eq('follower_id', userId)) as { following_id: string; status: 'pending' | 'accepted' }[]
  return Object.fromEntries(rows.map((r) => [r.following_id, r.status]))
}

export async function acceptFollower(me: string, follower: string) {
  check(await supabase.from('follows').update({ status: 'accepted' }).eq('follower_id', follower).eq('following_id', me))
}

/** Decline a request or remove a follower. */
export async function removeFollower(me: string, follower: string) {
  check(await supabase.from('follows').delete().eq('follower_id', follower).eq('following_id', me))
}

/** The owner of a session the current user may not be allowed to see. */
export async function fetchActivityOwner(id: string): Promise<ProfileLite | null> {
  const rows = check(await supabase.rpc('activity_owner', { aid: id })) as ProfileLite[]
  return rows[0] ?? null
}

export async function fetchFollowCounts(userId: string) {
  const [followers, following] = await Promise.all([
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', userId).eq('status', 'accepted'),
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', userId).eq('status', 'accepted'),
  ])
  return { followers: followers.count ?? 0, following: following.count ?? 0 }
}

export async function setFollow(me: string, other: string, follow: boolean) {
  if (follow) check(await supabase.from('follows').insert({ follower_id: me, following_id: other }))
  else check(await supabase.from('follows').delete().eq('follower_id', me).eq('following_id', other))
}

// --- Activities -------------------------------------------------------------------

export interface ActivityFilter {
  userIds?: string[]
  typeId?: string | null
  tagId?: number | null
  q?: string
  mediaOnly?: boolean
  projectId?: string | null
}

export async function fetchActivities(f: ActivityFilter, page: number): Promise<Activity[]> {
  if (f.userIds && f.userIds.length === 0) return []
  let select = ACTIVITY_FIELDS + `,media:activity_media${f.mediaOnly ? '!inner' : ''}(${MEDIA})`
  if (f.tagId) select += ',ft:activity_tags!inner(tag_id)'
  let q = supabase.from('activities').select(select)
  if (f.userIds) q = q.in('user_id', f.userIds)
  if (f.typeId) q = q.eq('type_id', f.typeId)
  if (f.projectId) q = q.eq('project_id', f.projectId)
  if (f.tagId) q = q.eq('ft.tag_id', f.tagId)
  const s = f.q?.replace(/[,()%*\\]/g, ' ').trim()
  if (s) q = q.or(`title.ilike.%${s}%,description.ilike.%${s}%`)
  q = q.order('started_at', { ascending: false }).range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)
  const rows = check(await q) as unknown as Activity[]
  return rows.map(normalize)
}

export async function fetchActivity(id: string): Promise<Activity | null> {
  const row = check(
    await supabase.from('activities').select(ACTIVITY_FIELDS + `,media:activity_media(${MEDIA})`).eq('id', id).maybeSingle(),
  ) as unknown as Activity | null
  return row ? normalize(row) : null
}

/** All of a user's activities in lightweight form, for streaks / heatmap / weekly summaries. */
export async function fetchStatRows(userId: string): Promise<StatRow[]> {
  const out: StatRow[] = []
  for (let from = 0; ; from += 1000) {
    const rows = check(
      await supabase
        .from('activities')
        .select('id,type_id,started_at,duration_seconds,activity_tags(tag_id)')
        .eq('user_id', userId)
        .order('started_at', { ascending: false })
        .range(from, from + 999),
    ) as unknown as StatRow[]
    out.push(...rows)
    if (rows.length < 1000) break
  }
  return out
}

export interface ActivityInput {
  type_id: string
  title: string
  description: string
  started_at: string
  duration_seconds: number
  visibility: Visibility
  project_id: string | null
}

export async function createActivity(userId: string, input: ActivityInput, tagIds: number[]): Promise<string> {
  const row = check(await supabase.from('activities').insert({ ...input, user_id: userId }).select('id').single()) as { id: string }
  if (tagIds.length) check(await supabase.from('activity_tags').insert(tagIds.map((tag_id) => ({ activity_id: row.id, tag_id }))))
  return row.id
}

export async function updateActivity(id: string, input: ActivityInput, tagIds: number[]) {
  check(await supabase.from('activities').update(input).eq('id', id))
  check(await supabase.from('activity_tags').delete().eq('activity_id', id))
  if (tagIds.length) check(await supabase.from('activity_tags').insert(tagIds.map((tag_id) => ({ activity_id: id, tag_id }))))
}

export async function addMediaRows(rows: { activity_id: string; user_id: string; kind: string; path: string; mime: string; position: number; label?: string }[]) {
  if (rows.length) check(await supabase.from('activity_media').insert(rows))
}

export async function removeMedia(ids: string[], paths: string[]) {
  if (paths.length) await supabase.storage.from('media').remove(paths)
  if (ids.length) check(await supabase.from('activity_media').delete().in('id', ids))
}

export async function deleteActivity(a: Pick<Activity, 'id' | 'media'>) {
  const paths = a.media.map((m) => m.path)
  if (paths.length) await supabase.storage.from('media').remove(paths)
  check(await supabase.from('activities').delete().eq('id', a.id))
}

export async function setMediaLabel(id: string, label: string) {
  check(await supabase.from('activity_media').update({ label: label.trim().slice(0, 80) }).eq('id', id))
}

// --- Projects ------------------------------------------------------------------------

const PROJECT = 'id,user_id,name,type_id,created_at,last_active_at'

/** A user's projects, most recently worked on first, with each one's (visible) sessions for totals. */
export async function fetchProjects(userId: string): Promise<ProjectSummary[]> {
  return check(
    await supabase.from('projects').select(`${PROJECT},activities(started_at,duration_seconds)`).eq('user_id', userId).order('last_active_at', { ascending: false }),
  ) as unknown as ProjectSummary[]
}

export async function fetchProject(id: string): Promise<(Project & { profile: ProfileLite }) | null> {
  return check(
    await supabase.from('projects').select(`${PROJECT},profile:profiles(${PROFILE_LITE})`).eq('id', id).maybeSingle(),
  ) as unknown as (Project & { profile: ProfileLite }) | null
}

/** Every visible file across a project's sessions, newest session first. */
export async function fetchProjectMedia(projectId: string): Promise<(Media & { activity: { id: string; title: string; started_at: string } })[]> {
  const rows = check(
    await supabase
      .from('activity_media')
      .select(`${MEDIA},activity:activities!inner(id,title,started_at,project_id)`)
      .eq('activity.project_id', projectId),
  ) as unknown as (Media & { activity: { id: string; title: string; started_at: string } })[]
  return rows.sort((a, b) => b.activity.started_at.localeCompare(a.activity.started_at) || a.position - b.position)
}

export async function createProject(userId: string, name: string, typeId: string | null): Promise<Project> {
  const clean = name.trim().slice(0, 80)
  const res = await supabase.from('projects').insert({ user_id: userId, name: clean, type_id: typeId }).select(PROJECT).single()
  if (!res.error) return res.data as Project
  if (res.error.code === '23505') throw new Error(`You already have a project called “${clean}”`)
  throw new Error(res.error.message)
}

export async function updateProject(id: string, patch: { name?: string; type_id?: string | null }) {
  const res = await supabase.from('projects').update(patch).eq('id', id)
  if (res.error?.code === '23505') throw new Error('You already have a project with that name')
  check(res)
}

/** Deletes the project only; its sessions stay, just without a project. */
export async function deleteProject(id: string) {
  check(await supabase.from('projects').delete().eq('id', id))
}

// --- Snaps & comments ---------------------------------------------------------------

export async function setSnap(activityId: string, userId: string, on: boolean) {
  if (on) check(await supabase.from('snaps').insert({ activity_id: activityId, user_id: userId }))
  else check(await supabase.from('snaps').delete().eq('activity_id', activityId).eq('user_id', userId))
}

export async function fetchSnappers(activityId: string): Promise<ProfileLite[]> {
  const rows = check(await supabase.from('snaps').select(`profile:profiles(${PROFILE_LITE})`).eq('activity_id', activityId).order('created_at'))
  return (rows as unknown as { profile: ProfileLite }[]).map((r) => r.profile)
}

export async function fetchComments(activityId: string): Promise<Comment[]> {
  return check(
    await supabase
      .from('comments')
      .select(`id,activity_id,user_id,body,created_at,profile:profiles(${PROFILE_LITE})`)
      .eq('activity_id', activityId)
      .order('created_at'),
  ) as unknown as Comment[]
}

export async function addComment(activityId: string, userId: string, body: string) {
  check(await supabase.from('comments').insert({ activity_id: activityId, user_id: userId, body: body.trim() }))
}

export async function deleteComment(id: number) {
  check(await supabase.from('comments').delete().eq('id', id))
}

// --- Notifications ---------------------------------------------------------------------

export async function fetchNotifications(userId: string): Promise<AppNotification[]> {
  return check(
    await supabase
      .from('notifications')
      .select(`id,kind,created_at,read_at,actor:profiles!notifications_actor_id_fkey(${PROFILE_LITE}),activity:activities(id,title,type_id),comment:comments(body)`)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(60),
  ) as unknown as AppNotification[]
}

export async function fetchUnreadCount(userId: string): Promise<number> {
  const res = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('read_at', null)
  if (res.error) throw new Error(res.error.message)
  return res.count ?? 0
}

export async function markNotificationsRead(userId: string) {
  check(await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', userId).is('read_at', null))
}

// --- Account ---------------------------------------------------------------------------

/** Every file under media/<user>/, including leftovers no session points to anymore. */
async function allMediaPaths(userId: string): Promise<string[]> {
  const bucket = supabase.storage.from('media')
  const list = async (folder: string) => {
    const out: { name: string }[] = []
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await bucket.list(folder, { limit: 100, offset })
      if (error) throw error
      out.push(...data)
      if (data.length < 100) return out
    }
  }
  const paths: string[] = []
  for (const folder of await list(userId)) for (const f of await list(`${userId}/${folder.name}`)) paths.push(`${userId}/${folder.name}/${f.name}`)
  return paths
}

export async function deleteAccount(userId: string) {
  const paths = await allMediaPaths(userId)
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await supabase.storage.from('media').remove(paths.slice(i, i + 100))
    if (error) throw error
  }
  const avatars = await supabase.storage.from('avatars').list(userId)
  if (avatars.data?.length) await supabase.storage.from('avatars').remove(avatars.data.map((o) => `${userId}/${o.name}`))
  await disablePushForSignOut()
  check(await supabase.rpc('delete_my_account'))
  await supabase.auth.signOut()
}
