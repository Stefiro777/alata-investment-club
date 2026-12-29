import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase-server'
import { RETENTION_MONTHS } from '@/lib/waitlist'
import { drainWaitlist } from '@/lib/waitlist-send'

export const maxDuration = 60

// Daily: sends what is left of the current opening (Resend daily limits spread a
// long list over several days) and deletes entries past the retention period.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const limit = new Date()
  limit.setMonth(limit.getMonth() - RETENTION_MONTHS)
  await createServiceClient().from('application_waitlist').delete().lt('consent_at', limit.toISOString())
  try {
    return NextResponse.json(await drainWaitlist())
  } catch (e) {
    console.error('[waitlist] cron failed:', e)
    return NextResponse.json({ error: 'Send failed' }, { status: 500 })
  }
}
