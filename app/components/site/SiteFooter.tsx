import Link from 'next/link'
import { orgInfo } from '@/lib/org-info'
import CookieSettingsLink from './CookieSettingsLink'

/**
 * Quiet footer for the public pages. The boards end each page on its own
 * scene, so this stays small: logo, contacts, legal links.
 */
export default function SiteFooter() {
  return (
    <footer className="bg-night text-ivory">
      <div className="rd-gutter flex flex-col gap-10 border-t border-ivory/15 py-12 md:flex-row md:items-end md:justify-between">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/redesign/logo-light.png" alt="Alata" width={800} height={431} className="h-10 w-auto" />
        </div>
        <div className="flex flex-col gap-3 text-[13px] text-ivory/80 md:items-end">
          <a href={`mailto:${orgInfo.email}`} className="hover:text-ivory">{orgInfo.email}</a>
          <div className="flex gap-6">
            <a href={orgInfo.social.linkedin} target="_blank" rel="noopener noreferrer" className="hover:text-ivory">LinkedIn</a>
            <a href={orgInfo.social.instagram} target="_blank" rel="noopener noreferrer" className="hover:text-ivory">Instagram</a>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px] text-ivory/55">
            <span>&copy; {new Date().getFullYear()} {orgInfo.name} &middot; C.F. {orgInfo.taxCode}</span>
            <Link href="/#about-info" className="hover:text-ivory">About</Link>
            <Link href="/privacy-policy" className="hover:text-ivory">Privacy</Link>
            <Link href="/cookie-policy" className="hover:text-ivory">Cookie Policy</Link>
            <CookieSettingsLink />
          </div>
        </div>
      </div>
    </footer>
  )
}
