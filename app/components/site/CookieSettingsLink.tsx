'use client'

import { openCookieSettings } from '@/lib/consent'

/** Footer link that reopens the cookie banner to change the choice. */
export default function CookieSettingsLink({ className = 'hover:text-ivory' }: { className?: string }) {
  return (
    <button type="button" onClick={openCookieSettings} className={className}>
      Manage cookies
    </button>
  )
}
