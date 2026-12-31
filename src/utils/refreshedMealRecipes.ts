import type { MealItemRef, MealPlanRead } from '../types/mealPlan.ts'
import type { ApiResponse } from '../types/api.ts'

type PlanResponse = { payload: ApiResponse<MealPlanRead>; etag: string }

/** The API can return success when a referenced item no longer exists. */
export const containsRefreshedRecipes = (plan: MealPlanRead | null, refs: MealItemRef[]): boolean => (
  Boolean(plan) && refs.length > 0 && refs.every((ref) => {
    const item = plan?.slots
      .find((slot) => slot.date === ref.slot_date && slot.slot_code === ref.slot_code)
      ?.items.find((candidate) => candidate.uuid === ref.item_uuid)
    return Boolean(item && item.item_type === 'recipe' && item.recipe_uuid && item.recipe_snapshot)
  })
)

export const refreshMealRecipes = async (
  refs: MealItemRef[],
  write: () => Promise<PlanResponse>,
  onWrite: (etag: string) => void,
  reload?: () => Promise<PlanResponse>,
): Promise<PlanResponse> => {
  const refreshed = await write()
  onWrite(refreshed.etag)
  if (refreshed.payload.status !== 'success' || !containsRefreshedRecipes(refreshed.payload.data ?? null, refs)) {
    throw new Error('La recette planifiée n’a pas pu être retrouvée. Recharge le planning avant de réessayer.')
  }
  if (!reload) return refreshed
  try {
    return await reload()
  } catch {
    throw new Error('La recette a été actualisée, mais le planning n’a pas pu être rechargé. Recharge la page.')
  }
}
