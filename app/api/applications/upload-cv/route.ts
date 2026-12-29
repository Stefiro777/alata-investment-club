import { NextResponse } from 'next/server'

// The CV upload belonged to the Analyst application, which is closed: operating
// members join by invitation. Old CVs stay in storage and in the Board panel.
export async function POST() {
  return NextResponse.json({ error: 'CV uploads are no longer accepted.' }, { status: 410 })
}
