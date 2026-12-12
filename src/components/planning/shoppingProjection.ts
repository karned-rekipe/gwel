import type { MealPlanRead } from '@/types/mealPlan'

export const collectPlanIngredientNames = (plan: MealPlanRead | null): Record<string, string> => {
  const names: Record<string, string> = {}
  const remember = (uuid: string | null | undefined, name: string | null | undefined): void => {
    if (uuid && name && !names[uuid]) names[uuid] = name
  }

  for (const slot of plan?.slots ?? []) {
    for (const item of slot.items) {
      remember(item.ingredient_uuid, item.ingredient_name)
      for (const ingredient of item.recipe_snapshot?.ingredients ?? []) {
        remember(ingredient.ingredient_uuid, ingredient.name)
      }
    }
    for (const occurrence of slot.routine_occurrences ?? []) {
      for (const ingredient of occurrence.ingredients) {
        remember(ingredient.ingredient_uuid, ingredient.name)
      }
      for (const ingredient of occurrence.recipe_snapshot?.ingredients ?? []) {
        remember(ingredient.ingredient_uuid, ingredient.name)
      }
    }
  }

  return names
}
