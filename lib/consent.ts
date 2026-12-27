// Cookie consent, shared by the banner, Google Analytics and the footer link.
// The choice is kept in localStorage, so it survives reloads and new tabs.

export type Consent = 'accepted' | 'declined'

export const CONSENT_KEY = 'alata-cookie-consent'
/** Empty when the variable is not set: Analytics then stays off. Inlined at build time. */
export const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? ''
const CHANGED = 'cookie-consent-updated'
const OPEN = 'cookie-settings-open'

export function readConsent(): Consent | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY)
    return v === 'accepted' || v === 'declined' ? v : null
  } catch {
    return null
  }
}

/** Removes the Google Analytics cookies (_ga, _ga_<id>) from this site. */
function clearAnalyticsCookies() {
  const names = document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(n => n === '_ga' || n.startsWith('_ga_') || n === '_gid')
  const host = location.hostname
  const domains = ['', host, `.${host}`, `.${host.split('.').slice(-2).join('.')}`]
  for (const n of names) for (const d of domains) {
    document.cookie = `${n}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ''}`
  }
}

const GA_HOSTS = /(^|\.)(googletagmanager\.com|google-analytics\.com|analytics\.google\.com)$/

function isGoogleAnalytics(url: unknown): boolean {
  try { return GA_HOSTS.test(new URL(String(url), location.href).hostname) } catch { return false }
}

type GaWindow = Window & { __gaBlocked?: boolean; __gaPatched?: boolean }

/**
 * After a Decline, the tag that was already loaded on this page still tries to
 * flush a last hit when the page closes. Drop every beacon/fetch/XHR to Google
 * until the visitor accepts again.
 */
function blockAnalyticsRequests() {
  const w = window as unknown as GaWindow
  w.__gaBlocked = true
  if (w.__gaPatched) return
  w.__gaPatched = true
  const blocked = (url: unknown) => !!w.__gaBlocked && isGoogleAnalytics(url)
  const beacon = navigator.sendBeacon?.bind(navigator)
  if (beacon) navigator.sendBeacon = (url, data) => (blocked(url) ? true : beacon(url, data))
  const f = window.fetch.bind(window)
  window.fetch = (input, init) => {
    const url = typeof input === 'string' || input instanceof URL ? input : input.url
    return blocked(url) ? Promise.resolve(new Response(null, { status: 204 })) : f(input, init)
  }
  const open = XMLHttpRequest.prototype.open
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
    if (blocked(url)) url = 'data:,'
    return (open as (...a: unknown[]) => void).call(this, method, url, ...rest)
  } as typeof XMLHttpRequest.prototype.open
}

/** Makes the page obey a choice, made here or in another tab. */
export function applyConsent(choice: Consent | null) {
  const w = window as unknown as Record<string, unknown> & GaWindow
  if (choice === 'accepted') {
    w.__gaBlocked = false
    return
  }
  // Stop an already loaded tag at once and remove what it set.
  w[`ga-disable-${GA_ID}`] = true
  if (choice === 'declined') {
    clearAnalyticsCookies()
    blockAnalyticsRequests()
  }
}

export function saveConsent(choice: Consent) {
  try { localStorage.setItem(CONSENT_KEY, choice) } catch { /* private mode: choice lasts this page */ }
  applyConsent(choice)
  window.dispatchEvent(new Event(CHANGED))
}

export function subscribeConsent(cb: () => void) {
  window.addEventListener(CHANGED, cb)
  window.addEventListener('storage', cb)
  return () => {
    window.removeEventListener(CHANGED, cb)
    window.removeEventListener('storage', cb)
  }
}

/** Opens the banner again (footer "Manage cookies"). */
export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN))
}

export function onCookieSettingsOpen(cb: () => void) {
  window.addEventListener(OPEN, cb)
  return () => window.removeEventListener(OPEN, cb)
}
