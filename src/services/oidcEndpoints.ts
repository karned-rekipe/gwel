export type OidcEndpointConfig = {
  baseUrl: string
  realm: string
  tokenUrl?: string
}

const realmBaseUrl = ({ baseUrl, realm }: OidcEndpointConfig): string => (
  `${baseUrl.replace(/\/$/, '')}/realms/${encodeURIComponent(realm)}`
)

export const buildOidcIssuer = (config: OidcEndpointConfig): string => realmBaseUrl(config)

export const buildOidcEndpoint = (
  config: OidcEndpointConfig,
  resource: 'auth' | 'token',
): string => {
  if (resource === 'token' && config.tokenUrl?.trim()) {
    return config.tokenUrl.trim()
  }

  return `${realmBaseUrl(config)}/protocol/openid-connect/${resource}`
}
