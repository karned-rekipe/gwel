export interface AccountIdentity {
  subject: string
  displayName: string
  email: string | null
  preferredUsername: string | null
  initials: string
}

const isRecord = (value: unknown): value is Record<string, unknown> => (
  typeof value === 'object' && value !== null && !Array.isArray(value)
)

const claim = (claims: Record<string, unknown>, name: string): string | null => {
  const value = claims[name]
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

const decodePayload = (token: string): Record<string, unknown> | null => {
  const payload = token.split('.')[1]
  if (!payload) return null

  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    const bytes = Uint8Array.from(globalThis.atob(padded), (character) => character.charCodeAt(0))
    const decoded: unknown = JSON.parse(new TextDecoder().decode(bytes))
    return isRecord(decoded) ? decoded : null
  } catch {
    return null
  }
}

export const accountInitials = (displayName: string): string => {
  const parts = displayName
    .trim()
    .split(/[\s@._-]+/)
    .filter(Boolean)

  if (!parts.length) return 'R'
  const selected = parts.length === 1 ? parts : [parts[0], parts[parts.length - 1]]
  return selected
    .map((part) => Array.from(part ?? '')[0] ?? '')
    .join('')
    .toLocaleUpperCase('fr-FR')
    .slice(0, 2)
}

export const accountIdentityFromToken = (token: string | null): AccountIdentity | null => {
  if (!token) return null
  const claims = decodePayload(token)
  if (!claims) return null

  const subject = claim(claims, 'sub')
  if (!subject) return null
  const email = claim(claims, 'email')
  const preferredUsername = claim(claims, 'preferred_username')
  const givenName = claim(claims, 'given_name')
  const familyName = claim(claims, 'family_name')
  const fullName = [givenName, familyName].filter(Boolean).join(' ')
  const displayName = claim(claims, 'name')
    ?? (fullName || null)
    ?? preferredUsername
    ?? email
    ?? 'Compte Rekipe'

  return {
    subject,
    displayName,
    email,
    preferredUsername,
    initials: accountInitials(displayName),
  }
}
