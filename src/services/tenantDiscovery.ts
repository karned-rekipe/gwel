import type { TenantSummary } from '../types/tenantAccess'
import { ApiClientError } from './apiClientError.ts'

// Seule cette lecture peut être rejouée. Le même client conserve l'URL et
// l'authentification, même si le navigateur a interrompu le premier XHR.
export async function discoverTenants(
  read: (adapter?: 'fetch') => Promise<TenantSummary[]>,
): Promise<TenantSummary[]> {
  try {
    return await read()
  } catch (error) {
    if (!(error instanceof ApiClientError && error.isNetworkFailure)) throw error
    await new Promise((resolve) => setTimeout(resolve, 500))
    return read('fetch')
  }
}
