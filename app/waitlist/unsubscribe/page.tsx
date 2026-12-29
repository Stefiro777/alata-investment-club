import type { Metadata } from 'next'
import SiteNav from '@/app/components/site/SiteNav'
import SiteFooter from '@/app/components/site/SiteFooter'
import UnsubscribeButton from './UnsubscribeButton'

export const metadata: Metadata = {
  title: 'Leave the waiting list — Alata Investment Club',
  robots: { index: false, follow: false },
}

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams
  return (
    <>
      <div className="relative min-h-[80vh] bg-ivory px-[var(--gutter)] pb-24 pt-[clamp(110px,12vw,150px)] text-night">
        <SiteNav tone="light" />
        <h1 className="rd-display text-[clamp(44px,6vw,72px)]">Leave the <em>waiting list</em></h1>
        <UnsubscribeButton token={token ?? ''} />
      </div>
      <SiteFooter />
    </>
  )
}
