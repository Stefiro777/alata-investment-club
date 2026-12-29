'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'

const TEAM_LABELS: Record<string, string> = {
  lab: 'Lab',
  events: 'Events',
  media: 'Media',
  alumni: 'Alumni',
  member: 'Member',
  engineering: 'Engineering',
  legal: 'Legal',
}

const LAB_SUBDIVISION_LABELS: Record<string, string> = {
  macro_markets: 'Macro & Markets',
  equity_valuation: 'Equity & Valuation',
  ma: 'M&A',
}

type InviteData = {
  email: string
  team: string
  lab_subdivision: string | null
}

type PageStatus = 'loading' | 'ready' | 'not_found' | 'used' | 'cancelled' | 'error'

/** A 410 is either an invitation already used or one the Board cancelled: the API says which. */
async function goneStatus(res: Response): Promise<'used' | 'cancelled'> {
  const body = await res.json().catch(() => ({})) as { code?: string }
  return body.code === 'cancelled' ? 'cancelled' : 'used'
}

function AcceptInviteForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token')

  const [status, setStatus] = useState<PageStatus>(() => (token ? 'loading' : 'not_found'))
  const [invite, setInvite] = useState<InviteData | null>(null)

  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [formError, setFormError] = useState<React.ReactNode | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!token) return

    let cancelled = false

    async function loadInvite() {
      try {
        const res = await fetch(`/api/accept-invite?token=${encodeURIComponent(token as string)}`)
        if (cancelled) return

        if (res.status === 404) {
          setStatus('not_found')
          return
        }
        if (res.status === 410) {
          const gone = await goneStatus(res)
          if (!cancelled) setStatus(gone)
          return
        }
        if (!res.ok) {
          setStatus('error')
          return
        }

        const data = (await res.json()) as InviteData
        setInvite(data)
        setStatus('ready')
      } catch {
        if (!cancelled) setStatus('error')
      }
    }

    loadInvite()
    return () => {
      cancelled = true
    }
  }, [token])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)

    if (!fullName.trim()) {
      setFormError('Full name is required.')
      return
    }
    if (password.length < 8) {
      setFormError('Password must be at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setFormError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          full_name: fullName.trim(),
          phone: phone.trim() || undefined,
          password,
        }),
      })

      if (res.status === 409) {
        setFormError(
          <>
            Questo indirizzo email risulta già registrato.{' '}
            <Link href="/login" className="text-forest underline hover:no-underline">
              Vai al login
            </Link>
            .
          </>
        )
        setSubmitting(false)
        return
      }

      if (res.status === 410) {
        // Invite consumed or cancelled in the meantime: show the same state as a stale link.
        setStatus(await goneStatus(res))
        setSubmitting(false)
        return
      }

      if (!res.ok) {
        const text = await res.text()
        let detail: string | undefined
        try {
          detail = text ? JSON.parse(text).error : undefined
        } catch {
          detail = undefined
        }
        setFormError(detail || 'Si è verificato un errore. Riprova più tardi.')
        setSubmitting(false)
        return
      }

      router.push('/login?msg=account-created')
    } catch {
      setFormError('Errore di rete. Riprova.')
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen">
      {/* Left — image panel */}
      <div className="hidden md:block md:w-1/2 relative bg-night">
        <div style={{ position: 'relative', zIndex: 1 }} className="h-full flex flex-col items-center justify-center px-12 text-white text-center">
          <p className="font-serif italic font-medium text-[clamp(36px,3.6vw,52px)] leading-[1.15] mb-5">
            Great investments start with great people.
          </p>
          <p className="text-xs tracking-widest uppercase text-white/60">
            Alata Investment Club — Brescia
          </p>
        </div>
      </div>

      {/* Right — form panel */}
      <div className="w-full md:w-1/2 bg-ivory flex items-center justify-center py-16 px-6 sm:px-12">
        <div className="w-full max-w-sm">
          <div className="text-center mb-10">
            <Link href="/" className="inline-block">
              <Image src="/redesign/logo-dark.png" alt="Alata Investment Club" width={800} height={431} className="mx-auto h-11 w-auto" />
            </Link>
            <h1 className="font-serif text-[44px] font-medium leading-[1.1] text-night mt-8">Create Your Account</h1>
            <p className="text-ink-500 text-sm mt-1">Set a password to complete your registration.</p>
          </div>

          <div className="pt-2">
            {status === 'loading' && (
              <div className="flex items-center justify-center gap-2 py-6 text-sm text-ink-500">
                <svg className="w-4 h-4 animate-spin flex-shrink-0" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Verifying invite link…
              </div>
            )}

            {status === 'not_found' && (
              <div className="space-y-4">
                <p className="text-red-600 text-sm border-l-2 border-red-400 pl-3 py-1">
                  Invito non valido o non trovato.
                </p>
                <p className="text-xs text-ink-500">
                  Contact{' '}
                  <a href="mailto:info@alatainvestmentclub.com" className="text-forest hover:underline">
                    info@alatainvestmentclub.com
                  </a>{' '}
                  to receive a new invitation, or{' '}
                  <Link href="/login" className="text-forest hover:underline">
                    go to login
                  </Link>
                  .
                </p>
              </div>
            )}

            {status === 'used' && (
              <div className="space-y-4">
                <p className="text-red-600 text-sm border-l-2 border-red-400 pl-3 py-1">
                  Questo invito è già stato utilizzato.
                </p>
                <p className="text-xs text-ink-500">
                  If you already created your account,{' '}
                  <Link href="/login" className="text-forest hover:underline">
                    sign in here
                  </Link>
                  . Otherwise contact{' '}
                  <a href="mailto:info@alatainvestmentclub.com" className="text-forest hover:underline">
                    info@alatainvestmentclub.com
                  </a>
                  .
                </p>
              </div>
            )}

            {status === 'cancelled' && (
              <div className="space-y-4">
                <p role="alert" className="text-red-600 text-sm border-l-2 border-red-400 pl-3 py-1">
                  This invitation was cancelled.
                </p>
                <p className="text-xs text-ink-500">
                  Write to{' '}
                  <a href="mailto:info@alatainvestmentclub.com" className="text-forest hover:underline">
                    info@alatainvestmentclub.com
                  </a>{' '}
                  if you think this is a mistake.
                </p>
              </div>
            )}

            {status === 'error' && (
              <div className="space-y-4">
                <p className="text-red-600 text-sm border-l-2 border-red-400 pl-3 py-1">
                  Si è verificato un errore. Riprova più tardi.
                </p>
                <p className="text-xs text-ink-500">
                  <Link href="/login" className="text-forest hover:underline">
                    Go to login
                  </Link>
                </p>
              </div>
            )}

            {status === 'ready' && invite && (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="block text-[13px] text-earth-700">
                    Email
                  </label>
                  <div className="w-full border-b border-night/20 py-2 font-serif text-[22px] text-night/70">
                    {invite.email}
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] text-earth-700">
                    Team
                  </label>
                  <div className="w-full border-b border-night/20 py-2 font-serif text-[22px] text-night/70">
                    {TEAM_LABELS[invite.team] ?? invite.team}
                  </div>
                </div>

                {invite.lab_subdivision && (
                  <div>
                    <label className="block text-[13px] text-earth-700">
                      Subdivision
                    </label>
                    <div className="w-full border-b border-night/20 py-2 font-serif text-[22px] text-night/70">
                      {LAB_SUBDIVISION_LABELS[invite.lab_subdivision] ?? invite.lab_subdivision}
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="fullName" className="block text-[13px] text-earth-700">
                    Full Name
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    required
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="John Doe"
                    className="rd-field text-night"
                  />
                </div>

                <div>
                  <label htmlFor="phone" className="block text-[13px] text-earth-700">
                    Phone <span className="text-ink-400 normal-case">(optional)</span>
                  </label>
                  <input
                    id="phone"
                    type="tel"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    placeholder="+39 333 123 4567"
                    className="rd-field text-night"
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-[13px] text-earth-700">
                    Password
                  </label>
                  <input
                    id="password"
                    type="password"
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="rd-field text-night"
                  />
                </div>

                <div>
                  <label htmlFor="confirm" className="block text-[13px] text-earth-700">
                    Confirm Password
                  </label>
                  <input
                    id="confirm"
                    type="password"
                    required
                    value={confirm}
                    onChange={e => setConfirm(e.target.value)}
                    placeholder="••••••••"
                    className="rd-field text-night"
                  />
                </div>

                {formError && (
                  <p className="text-red-600 text-xs border-l-2 border-red-400 pl-3 py-1">{formError}</p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-full bg-night hover:bg-moss text-ivory text-[12px] font-semibold uppercase tracking-[0.14em] py-4 px-6 transition-colors duration-fast flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed mt-2"
                >
                  {submitting ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Creating…
                    </>
                  ) : (
                    'Set Password & Create Account'
                  )}
                </button>
              </form>
            )}
          </div>

          <div className="mt-6 text-center">
            <Link href="/" className="text-xs text-ink-500 hover:text-ink-900 tracking-wide transition-colors">
              ← Back to homepage
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={<div />}>
      <AcceptInviteForm />
    </Suspense>
  )
}
