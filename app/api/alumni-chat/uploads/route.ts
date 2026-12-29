import { randomUUID } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getChatMember } from '@/lib/alumni-chat-server'
import { createServiceClient } from '@/lib/supabase-server'
import { isMembershipActive } from '@/lib/membership'
import { DOCUMENTS_BUCKET, fileError, safeFileName } from '@/lib/alumni-chat'

export const dynamic = 'force-dynamic'

// POST { name, size } — a one-time upload URL in the caller's own folder. The file
// goes straight to storage (request bodies here are limited to 4.5 MB); the bucket
// enforces size and type again.
export async function POST(req: NextRequest) {
  const me = await getChatMember()
  if (!me || !isMembershipActive(me)) return NextResponse.json({ error: 'Alumni Chat is for active members.' }, { status: 403 })
  const body = await req.json().catch(() => null)
  if (typeof body?.name !== 'string' || typeof body.size !== 'number') return NextResponse.json({ error: 'Invalid file.' }, { status: 400 })
  const problem = fileError(body)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })

  const path = `${me.id}/${randomUUID()}-${safeFileName(body.name)}`
  const { data, error } = await createServiceClient().storage.from(DOCUMENTS_BUCKET).createSignedUploadUrl(path)
  if (error) return NextResponse.json({ error: 'Documents cannot be uploaded right now.' }, { status: 503 })
  return NextResponse.json({ path, token: data.token })
}
