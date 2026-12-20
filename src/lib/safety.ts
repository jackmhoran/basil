// Reporting and blocking. The database does the hiding; this file sends the request and clears what's on screen.
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useMe } from './auth'
import { supabase } from './supabase'
import type { ProfileLite } from './types'

export type ReportKind = 'activity' | 'comment' | 'profile'

export const REPORT_REASONS = [
  { id: 'spam', label: 'Spam or a scam' },
  { id: 'harassment', label: 'Harassment or bullying' },
  { id: 'hate', label: 'Hate speech or symbols' },
  { id: 'sexual', label: 'Nudity or sexual content' },
  { id: 'violence', label: 'Violence or threats' },
  { id: 'self_harm', label: 'Self-harm or suicide' },
  { id: 'illegal', label: 'Something illegal' },
  { id: 'copyright', label: 'Uses someone’s work without permission' },
  { id: 'other', label: 'Something else' },
] as const

export type ReportReason = (typeof REPORT_REASONS)[number]['id']

export const REPORT_DETAILS_MAX = 1000

type Person = Pick<ProfileLite, 'id' | 'username'>

// --- API --------------------------------------------------------------------------------

export async function reportContent(kind: ReportKind, targetId: string | number, reason: ReportReason, details = '') {
  const { error } = await supabase.rpc('report_content', {
    p_kind: kind,
    p_target: String(targetId),
    p_reason: reason,
    p_details: details.trim().slice(0, REPORT_DETAILS_MAX),
  })
  if (error) throw new Error(error.message)
}

export async function blockUser(me: string, other: string) {
  const { error } = await supabase.from('blocks').insert({ blocker_id: me, blocked_id: other })
  if (!error || error.code === '23505') return // already blocked
  // Their profile is already hidden from us, so the insert policy refuses.
  if (error.code === '42501') throw new Error('This account isn’t available anymore')
  throw new Error(error.message)
}

export async function unblockUser(me: string, other: string) {
  const { error } = await supabase.from('blocks').delete().eq('blocker_id', me).eq('blocked_id', other)
  if (error) throw new Error(error.message)
}

export async function fetchBlocks(): Promise<ProfileLite[]> {
  const { data, error } = await supabase.rpc('my_blocks')
  if (error) throw new Error(error.message)
  return (data ?? []) as ProfileLite[]
}

// --- Hooks ------------------------------------------------------------------------------

/** Everything that can show another person. */
const PEOPLE_KEYS = [
  'blocks',
  'activities',
  'activity',
  'activityOwner',
  'profile',
  'projects',
  'project',
  'projectMedia',
  'comments',
  'snappers',
  'notifications',
  'myFollows',
  'following',
  'followCounts',
  'stats',
  'people',
]

/** Pages that aren't open are forgotten, so they never flash someone who was just blocked. Open ones refetch. */
function forgetHidden(qc: QueryClient) {
  for (const key of PEOPLE_KEYS) qc.removeQueries({ queryKey: [key], type: 'inactive' })
}
function refetchOpen(qc: QueryClient) {
  for (const key of PEOPLE_KEYS) void qc.invalidateQueries({ queryKey: [key] })
}

export function useBlocks() {
  const me = useMe()
  return useQuery({ queryKey: ['blocks', me.id], queryFn: fetchBlocks })
}

/** Confirms, then blocks. `onBlocked` runs before open pages refetch, so it can leave a page that is about to go empty. */
export function useBlock() {
  const me = useMe()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function block(person: Person, onBlocked?: () => void) {
    const ok = confirm(
      `Block @${person.username}? They won’t be able to find you or see your sessions, and you won’t see them. If either of you follows the other, that ends. We don’t tell them.`,
    )
    if (!ok) return
    setBusy(true)
    setError(null)
    try {
      await blockUser(me.id, person.id)
      forgetHidden(qc)
      onBlocked?.()
      refetchOpen(qc)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return { block, busy, error }
}

export function useUnblock() {
  const me = useMe()
  const qc = useQueryClient()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)

  async function unblock(person: Person) {
    if (!confirm(`Unblock @${person.username}? You’ll be able to find each other again. Follows don’t come back on their own.`)) return
    setBusyId(person.id)
    setError(null)
    try {
      await unblockUser(me.id, person.id)
      forgetHidden(qc)
      refetchOpen(qc)
    } catch (e) {
      setError(e)
    } finally {
      setBusyId(null)
    }
  }

  return { unblock, busyId, error }
}
