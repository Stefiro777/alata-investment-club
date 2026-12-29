/**
 * Dati ufficiali dell'associazione. Fonte unica per footer, privacy policy,
 * note legali e documenti. Non inserire qui la P.IVA.
 */
export const orgInfo = {
  /** Public brand name, without the legal form (footer, nav). */
  name: 'Alata Investment Club',
  legalName: 'Alata Investment Club APS',
  legalForm: 'Associazione di promozione sociale (APS), iscritta al RUNTS',
  taxCode: '95022960223',
  runtsNumber: '181880',
  runts:
    'Rep. n. 181880 — sezione Associazioni di promozione sociale (determinazione PAT-15/09/2026-10108, Provincia autonoma di Trento, 15/09/2026)',
  registeredOffice: 'Via Conti Lodron 62, 38089 Storo (TN), Italia',
  // TODO: DA COMPILARE
  operationalOffice: null as string | null,
  // TODO: DA COMPILARE
  foundedYear: null as number | null,
  email: 'info@alatainvestmentclub.com',
  website: 'alatainvestmentclub.com',
  pec: 'alatainvestmentclub@pec.poste.it',
  social: {
    linkedin: 'https://www.linkedin.com/company/alatainvestmentclub/',
    instagram: 'https://www.instagram.com/alata.club',
  },
} as const

export type OrgInfo = typeof orgInfo
