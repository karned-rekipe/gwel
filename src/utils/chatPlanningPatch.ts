import type { MutationProposal } from '@/types/chat'
import type { SlotPatchOperation } from '@/types/mealPlan'

export type AppliedPlanningPatch = {
  planUuid: string
  operations: SlotPatchOperation[]
}

const supportedOperations = new Set<SlotPatchOperation['op']>([
  'set_headcount',
  'set_members',
  'add_item',
  'update_item',
  'remove_item',
  'reorder_items',
  'set_preparation_progress',
])

const asRecord = (value: unknown): Record<string, unknown> | null => (
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
)

const isSlotPatchOperation = (value: unknown): value is SlotPatchOperation => {
  const operation = asRecord(value)
  return Boolean(
    operation
    && typeof operation.op === 'string'
    && supportedOperations.has(operation.op as SlotPatchOperation['op'])
    && typeof operation.slot_date === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(operation.slot_date)
    && typeof operation.slot_code === 'string'
    && operation.slot_code.trim(),
  )
}

export const appliedPlanningPatchFrom = (
  proposal: MutationProposal,
): AppliedPlanningPatch | null => {
  if (
    proposal.status !== 'applied'
    || !['planning_patch_calendar', 'planning_patch_meal_plan_slots'].includes(proposal.tool.name)
  ) return null

  const before = asRecord(proposal.before)
  const planUuid = proposal.tool.arguments.uuid ?? before?.uuid
  const payload = asRecord(proposal.tool.arguments.payload)
  const operations = payload?.operations
  if (
    typeof planUuid !== 'string'
    || !planUuid.trim()
    || !Array.isArray(operations)
    || operations.length === 0
    || !operations.every(isSlotPatchOperation)
  ) return null

  return { planUuid, operations }
}
