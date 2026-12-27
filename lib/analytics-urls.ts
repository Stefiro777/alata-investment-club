// Which pages Google Analytics may see, and what of their address. Pure, so it
// can be tested without a browser.

/** Areas and token-carrying pages that never reach Analytics. */
const EXCLUDED = [
  '/admin',
  '/dashboard',
  '/login',
  '/accept-invite',
  '/reset-password',
  '/update-password',
  '/verify',
]

/** Query parameters that describe a campaign; everything else is dropped. */
const CAMPAIGN_PARAMS = /^(utm_[a-z_]+|gclid|gbraid|wbraid|dclid)$/

export function isExcludedPath(pathname: string): boolean {
  const path = pathname.toLowerCase()
  return EXCLUDED.some(p => path === p || path.startsWith(`${p}/`))
}

/** The address as Analytics may see it: no hash, campaign parameters only. */
export function analyticsUrl(href: string): string {
  const url = new URL(href)
  const kept = new URLSearchParams()
  for (const [key, value] of url.searchParams) {
    if (CAMPAIGN_PARAMS.test(key)) kept.append(key, value)
  }
  const query = kept.toString()
  return `${url.origin}${url.pathname}${query ? `?${query}` : ''}`
}

/**
 * The referrer of a first page view. A private page of this site becomes the
 * home, not an empty string: given nothing, gtag reads document.referrer itself.
 */
export function analyticsReferrer(referrer: string, origin: string): string {
  if (!referrer) return ''
  const url = new URL(referrer)
  if (url.origin === origin && isExcludedPath(url.pathname)) return `${origin}/`
  return analyticsUrl(referrer)
}
