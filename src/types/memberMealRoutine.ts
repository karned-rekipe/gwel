import type { RecipeSnapshot } from '@/types/mealPlan'

export type DayOfWeek =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday'

export type MemberRoutineSourceType = 'recipe' | 'ingredients'

export interface MemberRoutineIngredient {
  ingredient_uuid: string
  name?: string | null
  quantity?: number | null
  unit?: string | null
}

export interface MemberRoutineException {
  uuid: string
  occurrence_date: string
  slot_code: string
  kind: 'skip'
  reason?: string | null
  created_at: string
}

export interface MemberMealRoutine {
  uuid: string
  version: number
  created_at: string
  updated_at: string
  member_id: string
  label: string
  active: boolean
  slot_code: string
  days_of_week: DayOfWeek[]
  valid_from?: string | null
  valid_to?: string | null
  repetitions: number
  source_type: MemberRoutineSourceType
  recipe_uuid?: string | null
  recipe_servings_per_repetition: number
  recipe_snapshot?: RecipeSnapshot | null
  ingredients: MemberRoutineIngredient[]
  exceptions: MemberRoutineException[]
}

export interface MemberRoutineIngredientPayload {
  ingredient_uuid: string
  quantity?: number | null
  unit?: string | null
}

export interface MemberMealRoutinePayload {
  member_id: string
  label: string
  active: boolean
  slot_code: string
  days_of_week: DayOfWeek[]
  valid_from?: string | null
  valid_to?: string | null
  repetitions: number
  source_type: MemberRoutineSourceType
  recipe_uuid?: string | null
  recipe_servings_per_repetition: number
  ingredients: MemberRoutineIngredientPayload[]
}

export interface MemberRoutineOccurrence {
  uuid: string
  routine_uuid: string
  member_id: string
  label: string
  occurrence_date: string
  slot_code: string
  repetitions: number
  source_type: MemberRoutineSourceType
  recipe_uuid?: string | null
  recipe_servings_per_repetition: number
  recipe_snapshot?: RecipeSnapshot | null
  ingredients: MemberRoutineIngredient[]
  provenance: 'generated'
  occurrence_key: string
}

export const DAYS_OF_WEEK: ReadonlyArray<{ value: DayOfWeek; label: string }> = [
  { value: 'monday', label: 'Lun' },
  { value: 'tuesday', label: 'Mar' },
  { value: 'wednesday', label: 'Mer' },
  { value: 'thursday', label: 'Jeu' },
  { value: 'friday', label: 'Ven' },
  { value: 'saturday', label: 'Sam' },
  { value: 'sunday', label: 'Dim' },
]

export const weeklyRoutineRepetitions = (routine: Pick<MemberMealRoutine, 'active' | 'days_of_week' | 'repetitions'>): number => (
  routine.active ? routine.days_of_week.length * routine.repetitions : 0
)
