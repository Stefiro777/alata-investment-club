'use client'

import type { ReactNode } from 'react'
import { MOTIVATION_WORDS, wordCount, type MemberRequest } from '@/lib/member-request'

export const EMPTY_REQUEST: MemberRequest = {
  nome: '',
  cognome: '',
  email: '',
  telephone_number: '',
  degree_programme: '',
  motivazione: '',
}

function Field({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`block text-[12px] text-earth-700 ${wide ? 'sm:col-span-2' : ''}`}>
      {label}
      {children}
    </label>
  )
}

/** The questions of a Member request: the same in the application and in the waiting list. */
export default function MemberFields({ value, onChange }: { value: MemberRequest; onChange: (next: MemberRequest) => void }) {
  const bind = (key: keyof MemberRequest) => ({
    required: true,
    value: value[key],
    onChange: (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value }),
    className: 'rd-field',
  })
  const words = wordCount(value.motivazione)
  return (
    <>
      <Field label="First name"><input autoComplete="given-name" maxLength={100} {...bind('nome')} /></Field>
      <Field label="Last name"><input autoComplete="family-name" maxLength={100} {...bind('cognome')} /></Field>
      <Field label="Email"><input type="email" autoComplete="email" maxLength={254} {...bind('email')} /></Field>
      <Field label="Phone"><input type="tel" autoComplete="tel" placeholder="+39" {...bind('telephone_number')} /></Field>
      <Field label="Degree course and year, or what you do" wide>
        <input maxLength={150} {...bind('degree_programme')} />
      </Field>
      <Field label="Why do you want to be part of the club?" wide>
        <textarea rows={2} maxLength={3000} {...bind('motivazione')} />
        <span className={`mt-1 block text-right text-[11px] ${words > MOTIVATION_WORDS ? 'text-[#8a2a1d]' : 'text-earth-500'}`}>{words}/{MOTIVATION_WORDS} words</span>
      </Field>
    </>
  )
}
