import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { isRoleCheckViolation, roleForInviteTeam, teamsForInvite } from '@/lib/roles'
import { checkInviteForAccept, isMissingColumn } from '@/lib/invite-status'

function adminClient() {
  return createSupabaseAdmin(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

type InviteRecord = {
  id: string
  email: string
  team: string
  lab_subdivision: string | null
  used_at: string | null
  revoked_at?: string | null
}

/** The invite of a token. Before the revoked_at SQL the column does not exist: read without it. */
async function findInvite(db: ReturnType<typeof adminClient>, token: string) {
  const full = await db
    .from('invites')
    .select('id, email, team, lab_subdivision, used_at, revoked_at')
    .eq('token', token)
    .maybeSingle()
  if (full.error && isMissingColumn(full.error)) {
    const legacy = await db
      .from('invites')
      .select('id, email, team, lab_subdivision, used_at')
      .eq('token', token)
      .maybeSingle()
    return { invite: legacy.data as InviteRecord | null, error: legacy.error }
  }
  return { invite: full.data as InviteRecord | null, error: full.error }
}

export async function GET(req: NextRequest) {
  const token = new URL(req.url).searchParams.get('token')
  if (!token) {
    return NextResponse.json({ error: 'Token required' }, { status: 400 })
  }

  const supabaseAdmin = adminClient()

  const { invite, error } = await findInvite(supabaseAdmin, token)
  if (error && !invite) {
    return NextResponse.json({ error: 'Invite not found' }, { status: 404 })
  }

  // Not found (404), used (410, code "used") or cancelled (410, code "cancelled").
  const check = checkInviteForAccept(invite)
  if (!check.ok) {
    return NextResponse.json({ error: check.error, code: check.code }, { status: check.status })
  }

  const { email, team, lab_subdivision } = invite!
  return NextResponse.json({ email, team, lab_subdivision })
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const token = typeof body.token === 'string' ? body.token : ''
    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : ''
    const phone = typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null
    const password = typeof body.password === 'string' ? body.password : ''

    if (!token) {
      return NextResponse.json({ error: 'Token required' }, { status: 400 })
    }
    if (!fullName) {
      return NextResponse.json({ error: 'Full name required' }, { status: 400 })
    }
    if (password.length < 8) {
      return NextResponse.json({ error: 'Password must be at least 8 characters' }, { status: 400 })
    }

    const supabaseAdmin = adminClient()

    // Revalidate the invite before creating anything: it must still exist, be unused and not cancelled.
    const { invite, error: inviteError } = await findInvite(supabaseAdmin, token)
    const check = checkInviteForAccept(inviteError && !invite ? null : invite)
    if (!check.ok) {
      return NextResponse.json({ error: check.error, code: check.code }, { status: check.status })
    }
    if (!invite) return NextResponse.json({ error: 'Invite not found' }, { status: 404 })

    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: invite.email,
      password,
      email_confirm: true,
    })

    if (createError || !created?.user) {
      // Race condition (e.g. double click): the auth user already exists.
      // Do not create club_members in that case — surface the error instead.
      const message = createError?.message ?? 'Failed to create user'
      const alreadyExists =
        createError?.code === 'email_exists' ||
        createError?.status === 422 ||
        /already registered|already exists/i.test(message)

      return NextResponse.json(
        { error: alreadyExists ? 'Un account con questa email esiste già.' : message },
        { status: alreadyExists ? 409 : 500 }
      )
    }

    const newMember = {
      user_id: created.user.id,
      email: invite.email,
      full_name: fullName,
      phone,
      teams: teamsForInvite(invite.team),
      lab_subdivision: invite.lab_subdivision ?? null,
    }

    // The role is the one the invitation names (a team, or member / engineering / legal).
    // Until the roles SQL widens club_members_role_check, the DB refuses the new values:
    // then the person joins as 'member', with the same teams, and sees no error.
    const role = roleForInviteTeam(invite.team)
    // A brand new member gets the free month (it starts at their first visit);
    // someone who already has a row is renewing and does not.
    const { data: earlier } = await supabaseAdmin.from('club_members').select('id').eq('email', invite.email).limit(1)
    let row: Record<string, unknown> = { ...newMember, role, trial_eligible: !earlier?.length }
    let { error: memberError } = await supabaseAdmin.from('club_members').insert(row)
    if (memberError && /trial_eligible/.test(memberError.message)) { // trial SQL not run yet
      row = { ...newMember, role }
      ;({ error: memberError } = await supabaseAdmin.from('club_members').insert(row))
    }
    if (memberError && role !== 'member' && isRoleCheckViolation(memberError)) {
      ;({ error: memberError } = await supabaseAdmin.from('club_members').insert({ ...row, role: 'member' }))
    }

    if (memberError) {
      return NextResponse.json({ error: memberError.message }, { status: 500 })
    }

    const { error: usedError } = await supabaseAdmin
      .from('invites')
      .update({ used_at: new Date().toISOString() })
      .eq('id', invite.id)

    if (usedError && process.env.NODE_ENV === 'development') {
      console.error('[accept-invite] failed to mark invite as used:', usedError.message)
    }

    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 })
  }
}
