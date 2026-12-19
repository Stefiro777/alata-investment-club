import type { Metadata } from 'next'
import Link from 'next/link'
import SiteNav from '@/app/components/site/SiteNav'
import SiteFooter from '@/app/components/site/SiteFooter'
import CookieSettingsLink from '@/app/components/site/CookieSettingsLink'
import { orgInfo } from '@/lib/org-info'

export const metadata: Metadata = {
  title: 'Cookie Policy — Alata Investment Club',
  alternates: { canonical: 'https://alatainvestmentclub.com/cookie-policy' },
}

const h2 = 'font-serif text-[28px] font-medium leading-[1.15] text-night mb-3'

export default function CookiePolicyPage() {
  return (
    <>
      <div className="relative min-h-screen bg-ivory px-[var(--gutter)] pb-24 pt-[clamp(110px,12vw,130px)] text-night">
        <SiteNav tone="light" />
        <div className="max-w-3xl">
          <p className="rd-eyebrow mb-4 text-earth-500">Legal</p>
          <h1 className="rd-display mb-4 text-[clamp(48px,6vw,72px)]">
            Cookie <em>Policy</em>
          </h1>
          <p className="mb-12 text-[14px] text-earth-700">Last updated: December 2026</p>

          <div className="space-y-10 text-[15px] leading-[1.75] text-earth-700">
            <section>
              <h2 className={h2}>1. What are cookies?</h2>
              <p>
                Cookies are small text files stored on your device when you visit a website. They let the site
                remember your preferences and, for some of them, measure how the site is used.
              </p>
            </section>

            <section>
              <h2 className={h2}>2. Who is responsible</h2>
              <p>
                The data controller is <strong>{orgInfo.legalName}</strong>, {orgInfo.registeredOffice}. More details
                are in our <Link href="/privacy-policy" className="text-club underline underline-offset-4">Privacy Policy</Link>.
              </p>
            </section>

            <section>
              <h2 className={h2}>3. What we use</h2>
              <div className="mt-3 space-y-4">
                <div>
                  <p className="font-semibold text-ink-900">Technical cookies — always active</p>
                  <p>
                    Session cookies that keep logged-in members signed in to the reserved area, set by our
                    authentication provider (Supabase). They are strictly necessary and do not require consent. We
                    also store your cookie choice in your browser&rsquo;s local storage so we do not ask you again on
                    every visit.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-ink-900">Google Analytics — only if you accept</p>
                  <p>
                    Analytics cookies (<code>_ga</code> and <code>_ga_*</code>) that tell us how visitors use the
                    site. They are set by Google, and the tag is not even loaded until you click Accept in the cookie
                    banner. If you decline, or change your mind later, no data is sent to Google and the cookies are
                    removed.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-ink-900">Vercel Web Analytics — cookie-free</p>
                  <p>Aggregated visit statistics that do not use cookies and do not identify you.</p>
                </div>
                <div>
                  <p className="font-semibold text-ink-900">Payments</p>
                  <p>
                    When you pay for an event, membership or merchandise, the payment is handled by Stripe, which may
                    set its own cookies on its pages under its own policy.
                  </p>
                </div>
              </div>
              <p className="mt-4">
                We do not use advertising or profiling cookies, and we do not sell your data.
              </p>
            </section>

            <section>
              <h2 className={h2}>4. Change your choice</h2>
              <p>
                You can reopen the cookie banner at any time to accept or decline analytics:{' '}
                <CookieSettingsLink className="text-club underline underline-offset-4" />. You can also manage or
                delete cookies in your browser; blocking technical cookies may stop the members area from working.
              </p>
              <ul className="mt-2 list-disc list-inside space-y-1">
                <li>Chrome: Settings → Privacy and security → Cookies</li>
                <li>Firefox: Settings → Privacy &amp; Security → Cookies and Site Data</li>
                <li>Safari: Settings → Privacy → Manage Website Data</li>
                <li>Edge: Settings → Cookies and site permissions</li>
              </ul>
            </section>

            <section>
              <h2 className={h2}>5. Contact</h2>
              <p>
                For any question about this Cookie Policy, write to{' '}
                <a href={`mailto:${orgInfo.email}`} className="text-club underline underline-offset-4">{orgInfo.email}</a>.
              </p>
            </section>
          </div>
        </div>
      </div>
      <SiteFooter />
    </>
  )
}
