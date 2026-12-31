import type { ApiResponse, PaginatedResponse } from '@/types/api'
import type { MemberRoutineOccurrence } from '@/types/memberMealRoutine'

export type MealPlanStatus = 'draft' | 'confirmed' | 'done' | 'abandoned'
export type SlotCode = string
export type MealItemType = 'recipe' | 'ingredient' | 'note' | 'prep_task' | 'mixed'
export type HeadcountSource = 'household_schedule' | 'manual'
export type PreparationTimerStatus = 'running' | 'paused' | 'ringing' | 'completed'

export interface RecipePreparationTimer {
  timer_id: string
  duration_seconds: number
  remaining_seconds: number
  status: PreparationTimerStatus
  started_at?: string | null
  ringing_since?: string | null
}

export interface RecipePreparationProgress {
  target_servings: number
  completed_ingredient_ids: string[]
  completed_equipment_ids: string[]
  completed_step_ids: string[]
  timers: RecipePreparationTimer[]
}

export interface RecipeSnapshotIngredient {
  ingredient_uuid: string
  name: string
  quantity: number | null
  unit: string | null
  season_months: number[]
  green_score?: number | null
  rayon?: string | null
  group?: string | null
}

export interface RecipeSnapshot {
  recipe_uuid: string
  title: string
  short_description?: string | null
  servings_default: number
  total_duration_min?: number | null
  ingredients: RecipeSnapshotIngredient[]
  snapshot_taken_at: string
  recipe_version?: number | null
  preparation_constraints?: RecipePreparationConstraintSnapshot[]
}

export interface RecipePreparationConstraintSnapshot {
  key: string
  label: string
  kind: string
  duration_type: 'active' | 'passive'
  duration_minutes: number
  depends_on: string[]
  reminder_lead_minutes?: number | null
  scales_with_servings: boolean
  source_step_uuid?: string | null
  source_step_rank: number
  source: 'explicit' | 'legacy_duration'
}

export interface MealItem {
  uuid: string
  position: number
  item_type: MealItemType
  headcount?: number | null
  member_ids: string[]
  recipe_uuid?: string | null
  recipe_snapshot?: RecipeSnapshot | null
  recipe_status?: string | null
  recipe_modified: boolean
  preparation_progress?: RecipePreparationProgress | null
  service_time?: string | null
  service_at?: string | null
  ingredient_uuid?: string | null
  ingredient_name?: string | null
  ingredient_quantity?: number | null
  ingredient_unit?: string | null
  note?: string | null
  legacy_id?: number | null
}

export interface MealPreparationOpenRequest {
  item: MealItem
  uuid: string
  recipe_uuid: string
  name: string
  slot_date: string
  slot_code: SlotCode
  fallback_member_ids: string[]
  fallback_headcount?: number | null
}

export interface MealSlot {
  date: string
  slot_code: SlotCode
  headcount?: number | null
  headcount_source?: HeadcountSource | null
  member_ids: string[]
  items: MealItem[]
  routine_occurrences?: MemberRoutineOccurrence[]
}

export interface MealPlanRead {
  uuid: string
  version: number
  created_at: string
  updated_at: string
  name: string
  status: MealPlanStatus
  date_start: string
  date_end: string
  slots: MealSlot[]
  preparation_tasks?: PreparationTask[]
  preparation_warnings?: PreparationPlanningWarning[]
  migration_metadata?: Record<string, string | number | boolean | null> | null
}

export interface MealPlanSummary {
  uuid: string
  name: string
  status: MealPlanStatus
  date_start: string
  date_end: string
  items_count: number
  headcount_avg?: number | null
  version: number
}

export interface MealItemRef {
  slot_date: string
  slot_code: string
  item_uuid: string
}

export interface MealPlanCreate {
  name: string
  date_start: string
  date_end: string
  status?: MealPlanStatus
  initial_slots?: MealSlotPayload[] | null
}

export interface MealPlanUpdate {
  name: string
  date_start: string
  date_end: string
  status: MealPlanStatus
  slots: MealSlotPayload[]
}

export interface MealSlotPayload {
  date: string
  slot_code: SlotCode
  headcount?: number | null
  headcount_source?: HeadcountSource | null
  member_ids?: string[]
  items: MealItemPayload[]
}

export interface MealItemPayload {
  uuid?: string | null
  position?: number | null
  item_type: MealItemType
  headcount?: number | null
  member_ids?: string[]
  recipe_uuid?: string | null
  recipe_snapshot?: RecipeSnapshot | null
  preparation_progress?: RecipePreparationProgress | null
  service_time?: string | null
  ingredient_uuid?: string | null
  ingredient_name?: string | null
  ingredient_quantity?: number | null
  ingredient_unit?: string | null
  note?: string | null
  legacy_id?: number | null
}

export interface SlotPatchOperation {
  op: 'set_headcount' | 'set_members' | 'add_item' | 'update_item' | 'remove_item' | 'reorder_items' | 'set_preparation_progress'
  slot_date: string
  slot_code: SlotCode
  headcount?: number | null
  member_ids?: string[]
  item_uuid?: string | null
  item?: MealItemPayload | null
  new_positions?: Record<string, number> | null
  preparation_progress?: RecipePreparationProgress | null
}

export type PreparationTaskStatus = 'todo' | 'completed' | 'cancelled'

export interface PreparationTask {
  uuid: string
  meal_plan_uuid: string
  plan_version?: number | null
  label: string
  scheduled_at: string
  calculated_scheduled_at: string
  target_meal_at: string
  source_meal_item_uuid?: string | null
  recipe_uuid?: string | null
  recipe_title?: string | null
  recipe_version?: number | null
  recipe_snapshot_taken_at?: string | null
  target_slot_code?: string | null
  source_step_uuid?: string | null
  source_step_rank?: number | null
  source_constraint_key?: string | null
  source_constraint_kind?: string | null
  kind: 'start' | 'reminder'
  provenance: 'automatic' | 'manual'
  status: PreparationTaskStatus
  manual_override: boolean
  completed_at?: string | null
  cancelled_at?: string | null
}

export interface PreparationPlanningWarning {
  code: string
  message: string
  meal_plan_uuid: string
  source_meal_item_uuid?: string | null
  source_constraint_key?: string | null
  target_meal_at?: string | null
  requires_confirmation: boolean
}

export interface PreparationPreview {
  service_at: string
  tasks: PreparationTask[]
  warnings: PreparationPlanningWarning[]
}

export interface ShoppingProjectionLine {
  source_type: string
  source_uuid: string
  slot_date: string
  slot_code: SlotCode
  scaled_quantity: number
  unit: string
  scale_factor: number
  headcount?: number | null
  routine_uuid?: string | null
  routine_label?: string | null
  occurrence_uuid?: string | null
  member_id?: string | null
  source_food_type?: string | null
  recipe_uuid?: string | null
  unit_quantity?: number | null
  occurrence_count?: number | null
}

export interface ShoppingProjectionIngredient {
  ingredient_uuid: string
  name?: string | null
  group?: string | null
  rayon?: string | null
  season_months: number[]
  lines: ShoppingProjectionLine[]
  aggregated: {
    quantity: number
    unit: string
  }
}

export interface ShoppingProjection {
  meal_plan_uuid: string
  period: { start: string; end: string }
  generated_at: string
  totals: {
    headcount_days: number
    ingredients_count: number
    groups_count: number
  }
  ingredients: ShoppingProjectionIngredient[]
  warnings: Array<{
    code: string
    ingredient_uuid?: string | null
    details?: string | null
    status?: string | null
    routine_uuid?: string | null
    member_id?: string | null
  }>
}

export type MealPlanApiResponse = ApiResponse<MealPlanRead>
export type MealPlanPage = PaginatedResponse<MealPlanSummary>
