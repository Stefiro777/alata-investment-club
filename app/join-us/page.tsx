import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase-server'
import SiteNav from '@/app/components/site/SiteNav'
import SiteFooter from '@/app/components/site/SiteFooter'
import { VeiledMedia, ScrollProgress } from '@/app/components/site/Media'
import { StatusPill } from '@/app/components/site/ui'
import JoinForm from './JoinForm'
import WaitlistForm from './WaitlistForm'
import MemberVoices from './MemberVoices'
import type { Review } from '@/lib/types'
import { ApplyGate, ApplyTrigger } from './ApplyGate'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Join Us — Alata Investment Club',
  description: 'Become a Member of Alata Investment Club: every event, every conversation, and your membership card.',
  alternates: { canonical: 'https://alatainvestmentclub.com/join-us' },
}

export default async function JoinUsPage() {
  const supabase = await createClient()
  const [{ data: rows }, { data: reviews }] = await Promise.all([
    supabase.from('settings').select('key, value').in('key', ['applications_open', 'applications_intake_label', 'show_events_reviews']),
    supabase.from('reviews').select('*').eq('type', 'events').eq('visible', true).order('created_at', { ascending: true }),
  ])
  const setting = (k: string) => rows?.find(r => r.key === k)?.value ?? null
  const open = setting('applications_open') === 'true'
  const intake = setting('applications_intake_label')

  return (
    <>
      {/* Opening */}
      <section className="relative flex min-h-[100svh] flex-col overflow-hidden bg-night text-ivory">
        <VeiledMedia image="/redesign/join-member.jpg" opacity={0.74} priority />
        <SiteNav tone="dark" />
        <div className="rd-gutter relative flex flex-1 flex-col justify-end pb-16 pt-28">
          <h1 className="rd-display text-[clamp(64px,10vw,128px)] leading-[1.1]">Be in<br /><em>the room.</em></h1>
          <p className="mt-8 max-w-[440px] text-[16px] leading-[1.7] text-ivory/[0.88]">
            Every event and every conversation, for those who want to belong to the club.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3.5">
            <StatusPill tone="dark">{open ? 'Open' : 'Closed'}</StatusPill>
            <span className="text-[14px] text-ivory/90">
              {open
                ? intake ? `Applications are open for the ${intake} intake.` : 'Applications are open.'
                : 'Applications are closed for now.'}
            </span>
          </div>
          {open
            ? <ApplyTrigger className="rd-italic mt-10 self-start text-[clamp(32px,3.3vw,40px)] leading-[1.2] hover:underline underline-offset-[0.18em]">Become a Member</ApplyTrigger>
            : <a href="#apply-member" className="rd-italic mt-10 self-start text-[clamp(32px,3.3vw,40px)] leading-[1.2] hover:underline underline-offset-[0.18em]">Join the waiting list</a>}
        </div>
      </section>

      {/* J5 · Members */}
      <section id="members" className="bg-moss py-[clamp(72px,9vw,110px)] text-ivory">
        <div className="rd-gutter">
          <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
            <div>
              <h2 className="rd-display text-[clamp(64px,8.7vw,104px)] leading-[1.12]">Members</h2>
              <p className="mt-4 max-w-[520px] text-[18px] leading-[1.7] text-ivory/[0.86]">You don&apos;t need to run the club to be part of it.</p>
            </div>
            {open && (
              <ApplyTrigger className="inline-flex items-center gap-2.5 self-start rounded-full border border-ivory/70 px-[30px] py-[15px] text-[12px] font-semibold uppercase tracking-[0.14em] hover:bg-ivory/10 md:mt-12">
                Become a Member <span aria-hidden className="text-[16px] tracking-normal">&rarr;</span>
              </ApplyTrigger>
            )}
          </div>
          <div className="mt-14 grid gap-14 md:grid-cols-[minmax(0,520px)_minmax(0,444px)] md:justify-between">
            <div className="space-y-6">
              {[
                ['Every event', 'Talks with founders and CEOs, company visits, days inside the exchange.'],
                ['The people', 'Students, alumni and speakers, in the same room.'],
                ['Your card', 'A digital membership card with a QR code, valid for the year.'],
              ].map(([t, b]) => (
                <div key={t} className="border-t border-ivory/30 pt-4">
                  <div className="rd-display text-[30px] leading-[1.12]">{t}</div>
                  <div className="mt-1.5 text-[14px] leading-[1.65] text-ivory/85">{b}</div>
                </div>
              ))}
            </div>
            <div>
              <div className="rd-eyebrow text-[11px] text-ivory/70">How it works</div>
              <ol className="mt-5 space-y-6">
                {[
                  ['Send your request', 'A few lines about you.'],
                  ['We check the fit', 'We read every request. We want the right people in the room.'],
                  ['Join, first month free', 'Your card is ready at once. Then the annual fee, renewed every year.'],
                ].map(([t, b], i) => (
                  <li key={t} className="grid grid-cols-[48px_minmax(0,1fr)] items-baseline">
                    <span className="rd-italic rd-num text-[36px] leading-[1.12]">{i + 1}</span>
                    <div>
                      <div className="rd-display text-[32px] leading-[1.12]">{t}</div>
                      <div className="mt-1 text-[14px] leading-[1.6] text-ivory/85">{b}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {setting('show_events_reviews') === 'true' && <MemberVoices reviews={(reviews ?? []) as Review[]} />}

      {/* J6 · Member request, or the waiting list while applications are closed */}
      {open ? (
        <ApplyGate className="scroll-mt-4 bg-ivory py-[clamp(72px,9vw,100px)] text-night">
          <div className="rd-gutter grid gap-10 md:grid-cols-[minmax(0,400px)_minmax(0,644px)] md:justify-between">
            <div>
              <h2 className="rd-display text-[clamp(52px,6vw,72px)] leading-[1.12]">Become a <em>Member</em></h2>
              <p className="mt-8 max-w-[380px] text-[15px] leading-[1.7] text-earth-700">Tell us a little about you. No CV needed.</p>
              <p className="mt-4 max-w-[380px] text-[13px] leading-[1.7] text-earth-500">
                We review every request. If it is a good fit, you receive an invitation: your first month is free, then you pay the annual fee.
              </p>
            </div>
            <JoinForm />
          </div>
        </ApplyGate>
      ) : (
        <section id="apply-member" className="scroll-mt-4 bg-ivory py-[clamp(72px,9vw,100px)] text-night">
          <div className="rd-gutter grid gap-10 md:grid-cols-[minmax(0,400px)_minmax(0,644px)] md:justify-between">
            <div>
              <h2 className="rd-display text-[clamp(52px,6vw,72px)] leading-[1.12]">Waiting <em>list</em></h2>
              <p className="mt-8 max-w-[380px] text-[15px] leading-[1.7] text-earth-700">
                Applications are closed for now. Tell us a little about you: we email you when they open. No CV needed.
              </p>
            </div>
            <WaitlistForm />
          </div>
        </section>
      )}

      <SiteFooter />
      <ScrollProgress />
    </>
  )
}
