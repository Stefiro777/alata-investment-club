'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useSyncExternalStore } from 'react'
import { applyConsent, GA_ID, readConsent, subscribeConsent } from '@/lib/consent'
import { analyticsReferrer, analyticsUrl, isExcludedPath } from '@/lib/analytics-urls'

/**
 * Google Analytics 4, loaded only after the visitor accepts in the cookie
 * banner and never on the private pages (lib/analytics-urls). Before a choice,
 * or after Decline, no request goes to Google and no _ga cookie is set.
 *
 * One view per path: the tag sends the first one itself when it is configured
 * (it does so even with send_page_view: false), the following ones are sent
 * from here. In the GA4 property, Enhanced measurement > "Page changes based on
 * browser history events" must be off, or every client-side navigation is
 * counted twice, the extra hit carrying the raw previous address as referrer.
 */

type GaWindow = Window & Record<string, unknown> & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void }

/** The path last counted, and the address sent for it. */
let lastPath: string | null = null
let lastLocation: string | null = null
let guarded = false

function setDisabled(pathname: string) {
  const off = readConsent() !== 'accepted' || isExcludedPath(pathname)
  ;(window as unknown as GaWindow)[`ga-disable-${GA_ID}`] = off
}

/** Only ever switches off: switching on again is left to the React effect. */
function disableOn(pathname: string) {
  if (isExcludedPath(pathname)) setDisabled(pathname)
}

/**
 * Switches the tag off before the address changes, so nothing it measures on
 * its own can see a private page: a React effect would run too late. Coming
 * back from a private page the tag stays off until the effect, so what it
 * fires on the history change (with the private address as referrer) is dropped.
 */
function guardNavigation() {
  if (guarded) return
  guarded = true
  for (const method of ['pushState', 'replaceState'] as const) {
    const original = window.history[method].bind(window.history)
    window.history[method] = (data, unused, url) => {
      if (url) disableOn(new URL(url, location.href).pathname)
      original(data, unused, url)
    }
  }
  window.addEventListener('popstate', () => disableOn(location.pathname), true)
}

/** Defines gtag and adds its script, once per page load. */
function loadTag(): (...args: unknown[]) => void {
  const w = window as unknown as GaWindow
  if (w.gtag) return w.gtag
  w.dataLayer = w.dataLayer || []
  // gtag.js reads the `arguments` object itself: a plain array is ignored.
  w.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer!.push(arguments)
  }
  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`
  document.head.appendChild(script)
  return w.gtag
}

function trackPage(pathname: string) {
  const page_location = analyticsUrl(location.href)
  const page_referrer = lastPath === null
    ? analyticsReferrer(document.referrer, location.origin)
    : lastLocation ?? `${location.origin}/`
  const first = !(window as unknown as GaWindow).gtag
  const gtag = loadTag()
  // `set` covers the events gtag sends by itself (scroll, engagement) too.
  gtag('set', { page_location, page_referrer })
  if (first) {
    gtag('js', new Date())
    gtag('config', GA_ID)
  } else {
    gtag('event', 'page_view', { page_location, page_referrer, page_title: document.title })
  }
  lastPath = pathname
  lastLocation = page_location
}

export default function GoogleAnalytics() {
  const pathname = usePathname()
  const consent = useSyncExternalStore(subscribeConsent, readConsent, () => null)

  useEffect(() => {
    if (!GA_ID) return
    guardNavigation()
    applyConsent(consent)
    setDisabled(pathname)
    if (isExcludedPath(pathname)) {
      // The next public page is a new view, referred by no private address.
      if (lastPath !== null) {
        lastPath = ''
        lastLocation = null
      }
      return
    }
    if (consent === 'accepted' && pathname !== lastPath) trackPage(pathname)
  }, [consent, pathname])

  return null
}
