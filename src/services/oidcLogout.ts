interface EndSessionOptions {
  baseUrl: string
  realm: string
  clientId: string
  postLogoutRedirectUri?: string
  idToken: string | null
}

export const buildEndSessionUrl = ({
  baseUrl,
  realm,
  clientId,
  postLogoutRedirectUri,
  idToken,
}: EndSessionOptions): string => {
  const endpoint = `${baseUrl.replace(/\/$/, '')}/realms/${encodeURIComponent(realm)}`
    + '/protocol/openid-connect/logout'
  const parameters = new URLSearchParams({
    client_id: clientId,
  })
  if (postLogoutRedirectUri) {
    parameters.set('post_logout_redirect_uri', postLogoutRedirectUri)
  }
  if (idToken) parameters.set('id_token_hint', idToken)
  return `${endpoint}?${parameters.toString()}`
}
