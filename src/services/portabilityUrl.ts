/** Restrict bearer-authenticated downloads to the configured portability service. */
export const trustedPortabilityDownloadUrl = (value: string, baseUrl: string, origin: string): string => {
  const base = new URL(baseUrl.replace(/\/$/, '') + '/', origin)
  const target = new URL(value, origin)
  if (
    target.origin !== base.origin
    || target.username !== ''
    || target.password !== ''
    || target.hash !== ''
    || target.search !== ''
    || !target.pathname.startsWith(base.pathname)
  ) {
    throw new Error('Le lien de téléchargement ne correspond pas au service attendu.')
  }
  return target.href
}

export const portabilityGrantHeaders = (grant: { expires: number, signature: string }): Record<string, string> => {
  if (!Number.isSafeInteger(grant.expires) || grant.expires <= 0 || !/^[0-9a-f]{64}$/.test(grant.signature)) {
    throw new Error('L’autorisation de téléchargement est invalide.')
  }
  return { 'X-Download-Expires': String(grant.expires), 'X-Download-Signature': grant.signature }
}
