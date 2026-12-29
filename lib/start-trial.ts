import type { SupabaseClient } from '@supabase/supabase-js'
import { needsTrialStart, trialEnd, type MembershipFields } from '@/lib/membership'

/**
 * Starts the free month on the member's first visit, with the service role.
 * The date is written only while the column is empty, so it can never be reset.
 * Returns the member with the date that is now on the row.
 */
export async function startTrialIfDue<T extends MembershipFields & { id: string }>(service: SupabaseClient, member: T): Promise<T> {
  if (!needsTrialStart(member)) return member
  const ends = trialEnd(new Date()).toISOString()
  const { error } = await service
    .from('club_members')
    .update({ trial_ends_at: ends })
    .eq('id', member.id)
    .is('trial_ends_at', null)
  if (error) {
    console.error('[trial] could not start:', error.message)
    return member
  }
  return { ...member, trial_ends_at: ends }
}
