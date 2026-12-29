'use client'

import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

const EVENT = 'join-apply-open'

/** Link to the request form: it reveals the form (hidden until now) and scrolls to it. */
export function ApplyTrigger({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <a
      href="#apply-member"
      className={className}
      onClick={e => {
        e.preventDefault()
        window.dispatchEvent(new CustomEvent(EVENT))
      }}
    >
      {children}
    </a>
  )
}

/** The request section stays out of the page until its button is pressed. */
export function ApplyGate({ className, children }: { className: string; children: ReactNode }) {
  const [shown, setShown] = useState(false)
  const ref = useRef<HTMLElement>(null)
  const pending = useRef(false)

  useEffect(() => {
    const open = () => { pending.current = true; setShown(true) }
    window.addEventListener(EVENT, open)
    // Arriving on /join-us#apply-member opens the form.
    const raf = requestAnimationFrame(() => { if (location.hash === '#apply-member') open() })
    return () => { window.removeEventListener(EVENT, open); cancelAnimationFrame(raf) }
  }, [])

  useEffect(() => {
    if (shown && pending.current) {
      pending.current = false
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [shown])

  if (!shown) return null
  return <section ref={ref} id="apply-member" className={className}>{children}</section>
}
