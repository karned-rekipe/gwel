export type TenantRole = 'admin' | 'member' | 'child' | 'guest'
export type MembershipStatus = 'invited' | 'active' | 'disabled' | 'removed'
export type InvitationStatus = 'pending' | 'accepted' | 'cancelled' | 'expired'

export interface TenantSummary {
  tenant_id: string
  name: string
  status: 'requested' | 'provisioning' | 'active' | 'failed' | 'suspended'
  version: number
  roles: TenantRole[]
}
export interface TenantMembership {
  membership_id: string
  email: string
  display_name: string | null
  role: TenantRole
  status: MembershipStatus
  created_at: string
  updated_at: string
}

export interface TenantInvitation {
  invitation_id: string
  email: string
  role: TenantRole
  status: InvitationStatus
  delivery_state?: 'unknown' | 'sent' | null
  expires_at: string
  created_at: string
  updated_at: string
}

export interface PendingTenantInvitation extends TenantInvitation {
  tenant_id: string
  tenant_name: string
}

export interface VersionedCollection<T> {
  items: T[]
  etag: string
}

export interface HouseholdLinkGrant {
  grant: string
  expires_at: string
}

