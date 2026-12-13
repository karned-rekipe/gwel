export interface RuntimeConfig {
  tenantUri?: string
  keycloak?: {
    baseUrl?: string
    realm?: string
    clientId?: string
  }
}

type RuntimeWindow = Window &
  typeof globalThis & {
    __REKIPE_RUNTIME_CONFIG__?: unknown
  }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const readOptionalString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined

export const parseRuntimeConfig = (value: unknown): RuntimeConfig => {
  if (!isRecord(value)) {
    return {}
  }

  const tenantUri = readOptionalString(value.tenantUri)
  const rawKeycloak = isRecord(value.keycloak) ? value.keycloak : undefined
  const baseUrl = readOptionalString(rawKeycloak?.baseUrl)
  const realm = readOptionalString(rawKeycloak?.realm)
  const clientId = readOptionalString(rawKeycloak?.clientId)
  const keycloak = rawKeycloak
    ? {
        ...(baseUrl ? { baseUrl } : {}),
        ...(realm ? { realm } : {}),
        ...(clientId ? { clientId } : {}),
      }
    : undefined

  return {
    ...(tenantUri ? { tenantUri } : {}),
    ...(keycloak && Object.keys(keycloak).length > 0 ? { keycloak } : {}),
  }
}

export const loadRuntimeConfig = (): RuntimeConfig => {
  if (typeof window === 'undefined') {
    return {}
  }

  return parseRuntimeConfig((window as RuntimeWindow).__REKIPE_RUNTIME_CONFIG__)
}
