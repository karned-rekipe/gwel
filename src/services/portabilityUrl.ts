/** Restrict bearer-authenticated downloads to the configured portability service. */
export const trustedPortabilityDownloadUrl = (value: string, baseUrl: string, origin: string): string => {
  const base = new URL(baseUrl.replace(/\/$/, '') + '/', origin)
  const target = new URL(value, origin)
  if (
    target.origin !== base.origin
    || target.username !== ''
    || target.password !== ''
    || target.hash !== ''
    || !target.pathname.startsWith(base.pathname)
  ) {
    throw new Error('Le lien de téléchargement ne correspond pas au service attendu.')
  }
  return target.href
}
