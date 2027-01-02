import type { HouseholdMember } from '../../types/householdMember.ts'

export const householdLinkMatches = (people: readonly HouseholdMember[], membershipId: string, expectedPersonId: string | null): boolean => {
  const linked = people.filter((person) => person.membership_id === membershipId)
  return expectedPersonId ? linked.length === 1 && linked[0]?.uuid === expectedPersonId : linked.length === 0
}
