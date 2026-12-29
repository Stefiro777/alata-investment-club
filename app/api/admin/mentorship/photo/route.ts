import { randomUUID } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { requirePrivilegedAccess } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase-server'
import { PHOTO_BUCKET } from '@/lib/mentorship'

const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const MAX_BYTES = 4 * 1024 * 1024

export async function POST(req: NextRequest) {
  if (!(await requirePrivilegedAccess())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const file = (await req.formData()).get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: 'Missing file' }, { status: 400 })
  const ext = TYPES[file.type]
  if (!ext || file.size > MAX_BYTES) return NextResponse.json({ error: 'Use a JPG, PNG or WebP up to 4 MB.' }, { status: 400 })

  const path = `mentors/${randomUUID()}.${ext}`
  const { error } = await createServiceClient().storage.from(PHOTO_BUCKET)
    .upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ path })
}
