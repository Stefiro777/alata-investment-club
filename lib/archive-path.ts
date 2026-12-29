// admin_documents.file_url holds either the storage path inside the private
// admin-archive bucket or, for older rows, the old public URL of that file.

const MARKER = '/object/public/admin-archive/'

/** The path to sign, or null when the value is some other web address. */
export function archivePath(value: string): string | null {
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
