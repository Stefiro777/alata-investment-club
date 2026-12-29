// partner_documents.file_url holds the storage path inside the private
// partner-documents bucket; rows written before hold the old public URL.

export const PARTNER_DOCUMENTS_BUCKET = 'partner-documents'
const MARKER = `/object/public/${PARTNER_DOCUMENTS_BUCKET}/`

export function partnerDocumentPath(value: string): string | null {
  if (!/^https?:\/\//i.test(value)) return value || null
  const at = value.indexOf(MARKER)
  if (at === -1) return null
  const raw = value.slice(at + MARKER.length).split('?')[0]
  try {
    return decodeURIComponent(raw) || null
  } catch {
    return raw || null
  }
}
