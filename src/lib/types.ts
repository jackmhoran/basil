export type Visibility = 'public' | 'private'
export type MediaKind = 'image' | 'video' | 'audio'

export interface Profile {
  id: string
  username: string
  display_name: string
  bio: string
  avatar_path: string | null
  timezone: string
  is_private: boolean
  created_at: string
}

export type ProfileLite = Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_path'> & { is_private?: boolean }

export interface ActivityType {
  id: string
  name: string
  emoji: string
  sort: number
}

export interface Tag {
  id: number
  type_id: string
  name: string
}

export interface Media {
  id: string
  activity_id: string
  kind: MediaKind
  path: string
  mime: string
  position: number
  label: string
}

export interface Activity {
  id: string
  user_id: string
  type_id: string
  title: string
  description: string
  started_at: string
  duration_seconds: number
  visibility: Visibility
  created_at: string
  project_id: string | null
  project: ProjectLite | null
  profile: ProfileLite
  activity_tags: { tag: Tag }[]
  media: Media[]
  snaps: { user_id: string }[]
  comments: { count: number }[]
}

export interface Comment {
  id: number
  activity_id: string
  user_id: string
  body: string
  created_at: string
  profile: ProfileLite
}

/** Lightweight row used for streaks, heatmap and weekly summaries. */
export interface StatRow {
  id: string
  type_id: string
  started_at: string
  duration_seconds: number
  activity_tags: { tag_id: number }[]
}

export type NotificationKind = 'snap' | 'comment' | 'follow' | 'follow_request' | 'follow_accept'
export type FollowStatus = 'none' | 'pending' | 'accepted'

export interface AppNotification {
  id: number
  kind: NotificationKind
  created_at: string
  read_at: string | null
  actor: ProfileLite
  activity: { id: string; title: string; type_id: string } | null
  comment: { body: string } | null
}

export interface Project {
  id: string
  user_id: string
  name: string
  type_id: string | null
  created_at: string
  last_active_at: string
}

export type ProjectLite = Pick<Project, 'id' | 'name' | 'type_id'>

/** A project with the light stats used in lists. */
export interface ProjectSummary extends Project {
  activities: { started_at: string; duration_seconds: number }[]
}
