'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import DashboardClient from '../DashboardClient'
import { Section } from '@/app/components/member/ui'
import type { Resource } from '@/lib/types'

/** Board ACad, bottom: the resources in five folders (moved from /dashboard/resources). */
export function JobResources({ displayName }: { displayName: string }) {
  const [resources, setResources] = useState<Resource[] | null>(null)
  useEffect(() => {
    createClient()
      .from('resources')
      .select('id, title, description, url, category, subcategory, subcategory_order, is_folder, order_index, created_at')
      .order('order_index', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true })
      .then(({ data }) => setResources((data ?? []) as Resource[]))
  }, [])
  return (
    <Section id="resources" title="Resources" meta="Career · Master · Learning · Alata documents">
      {resources === null
        ? <p className="py-6 text-[13px] text-earth-600">Loading…</p>
        : <DashboardClient displayName={displayName} resources={resources} />}
    </Section>
  )
}
