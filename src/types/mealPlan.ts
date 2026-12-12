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
