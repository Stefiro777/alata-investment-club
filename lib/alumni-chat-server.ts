// Server-only queries shared by the /api/alumni-chat routes. Uses the service
// client: the tables have no policies, so every check happens here.

import { getSessionMember } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase-server'
import { openSlots, type AvailabilityRow, type Slot } from '@/lib/alumni-chat'

/** The signed-in member with every column, or null. The browser never says who they are. */
export async function getChatMember() {
  const session = await getSessionMember()
  if (!session) return null
  const { data } = await createServiceClient().from('club_members').select('*').eq('id', session.id).maybeSingle()
  return data
}

export async function getProfile(memberId: string) {
  const { data, error } = await createServiceClient().from('alumni_chat_profiles').select('*').eq('member_id', memberId).maybeSingle()
  if (error) throw new Error(error.message)
  return data as { member_id: string; visible: boolean; meeting_link: string | null; company: string | null; position: string | null } | null
}

export async function getAvailability(memberId: string) {
  const { data, error } = await createServiceClient()
    .from('alumni_chat_availability').select('*').eq('member_id', memberId).order('type').order('day_of_week').order('date').order('start_time')
  if (error) throw new Error(error.message)
  return (data ?? []) as (AvailabilityRow & { id: string })[]
}

export async function getOpenSlots(alumnusId: string): Promise<Slot[]> {
  const [rows, taken] = await Promise.all([
    getAvailability(alumnusId),
    createServiceClient().from('alumni_chat_bookings').select('starts_at').eq('alumnus_id', alumnusId).is('cancelled_at', null).gte('starts_at', new Date().toISOString()),
  ])
  if (taken.error) throw new Error(taken.error.message)
  return openSlots(rows, (taken.data ?? []).map(b => b.starts_at as string))
}

/** "Master, year 2 · Finance" from the account, or null. */
export function courseOf(m: { degree_programme?: string | null; study_level?: string | null; study_year?: number | null }): string | null {
  const level = m.study_level ? `${m.study_level === 'master' ? 'Master' : 'Bachelor'}${m.study_year ? `, year ${m.study_year}` : ''}` : null
  return [m.degree_programme, level].filter(Boolean).join(' · ') || null
}
