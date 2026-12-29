import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { isFeeExempt, isMembershipActive } from '@/lib/membership'

export const dynamic = 'force-dynamic'

const supabase = createSupabaseAdmin(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(req: NextRequest) {
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ valid: false })

  const { data } = await supabase
    .from('club_members')
    .select('full_name, role, membership_expires_at, membership_removed_at')
    .eq('member_id', id)
    .maybeSingle()

  if (!data) return NextResponse.json({ valid: false })

  if (!isMembershipActive(data)) return NextResponse.json({ valid: false })

  return NextResponse.json({
    valid: true,
    name: data.full_name,
    role: data.role,
    // No expiry while exempt: the stored date does not apply.
    expires_at: isFeeExempt(data) ? null : data.membership_expires_at,
  })
}
