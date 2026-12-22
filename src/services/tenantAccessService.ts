import { appConfig } from '@/config/env'
import type {
  MembershipStatus,
  HouseholdLinkGrant,
  PendingTenantInvitation,
  TenantInvitation,
  TenantMembership,
  TenantRole,
  TenantSummary,
  VersionedCollection,
} from '@/types/tenantAccess'
import { createHttpClient } from './http'
import { discoverTenants } from './tenantDiscovery'

interface Envelope<T> {
  data: T
}
const client = createHttpClient(appConfig.services.tenantAccessApiBaseUrl)

const collection = <T>(data: T[], etag: string | undefined): VersionedCollection<T> => ({
  items: data,
  etag: etag ?? '',
})

export const tenantAccessService = {
  listTenants: () => discoverTenants(async (adapter) => {
    const response = await client.get<Envelope<TenantSummary[]>>('/v1/tenants', { adapter })
    return response.data.data
  }),

  listMemberships: async (tenantId: string): Promise<VersionedCollection<TenantMembership>> => {
    const response = await client.get<Envelope<TenantMembership[]>>(
      `/v1/tenants/${tenantId}/memberships`,
    )
    return collection(response.data.data, response.headers.etag)
  },

  listInvitations: async (tenantId: string): Promise<VersionedCollection<TenantInvitation>> => {
    const response = await client.get<Envelope<TenantInvitation[]>>(
      `/v1/tenants/${tenantId}/invitations`,
    )
    return collection(response.data.data, response.headers.etag)
  },

  listPendingInvitations: async (): Promise<PendingTenantInvitation[]> => {
    const response = await client.get<Envelope<PendingTenantInvitation[]>>(
      '/v1/invitations/pending',
    )
    return response.data.data
  },

  acceptInvitation: async (invitationId: string): Promise<void> => {
    await client.post(`/v1/invitations/${invitationId}/accept`)
  },

  invite: async (
    tenantId: string,
    etag: string,
    payload: { email: string; role: TenantRole },
  ): Promise<void> => {
    await client.post(`/v1/tenants/${tenantId}/invitations`, payload, {
      headers: { 'If-Match': etag },
    })
  },

  resendInvitation: async (
    tenantId: string,
    invitationId: string,
    etag: string,
  ): Promise<void> => {
    await client.post(
      `/v1/tenants/${tenantId}/invitations/${invitationId}/resend`,
      undefined,
      { headers: { 'If-Match': etag } },
    )
  },

  cancelInvitation: async (
    tenantId: string,
    invitationId: string,
    etag: string,
  ): Promise<void> => {
    await client.delete(`/v1/tenants/${tenantId}/invitations/${invitationId}`, {
      headers: { 'If-Match': etag },
    })
  },

  updateMembership: async (
    tenantId: string,
    membershipId: string,
    etag: string,
    payload: { role?: TenantRole; status?: MembershipStatus },
  ): Promise<void> => {
    await client.patch(
      `/v1/tenants/${tenantId}/memberships/${membershipId}`,
      payload,
      { headers: { 'If-Match': etag } },
    )
  },

  createHouseholdLinkGrant: async (
    tenantId: string,
    membershipId: string,
  ): Promise<HouseholdLinkGrant> => {
    const response = await client.post<Envelope<HouseholdLinkGrant>>(
      `/v1/tenants/${tenantId}/memberships/${membershipId}/household-link-grant`,
    )
    return response.data.data
  },
}

