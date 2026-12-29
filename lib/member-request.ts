// The questions of a Member request, checked the same way for the application
// and for the waiting list.
import { normalizePhone, PHONE_ERROR } from './phone.ts'

export const MOTIVATION_WORDS = 200

export const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length

export type MemberRequest = {
  nome: string
  cognome: string
  email: string
  telephone_number: string
  degree_programme: string
  motivazione: string
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export function parseMemberRequest(body: Record<string, unknown>): MemberRequest | { error: string } {
  const nome = str(body.nome, 100)
  const cognome = str(body.cognome, 100)
  const email = str(body.email, 254)
  const degree_programme = str(body.degree_programme, 150)
  const motivazione = str(body.motivazione, 3000)

  if (!nome || !cognome || !degree_programme || !motivazione) return { error: 'Missing required fields' }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'A valid email is required.' }
  const telephone_number = normalizePhone(body.telephone_number)
  if (!telephone_number) return { error: PHONE_ERROR }
  if (wordCount(motivazione) > MOTIVATION_WORDS) return { error: 'Motivation must not exceed 200 words.' }
  return { nome, cognome, email, telephone_number, degree_programme, motivazione }
}
