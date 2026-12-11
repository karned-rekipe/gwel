export interface IngredientPortionSource {
  quantity?: number | null
  unit?: string | null
  unit_profile?: {
    reference_unit?: string | null
    default_recipe_unit?: string | null
  } | null
}

export interface IngredientPortionParseResult {
  value: number | null
  error: string | null
}

export interface IngredientPlanningPortion {
  quantity: number
  unit: string
}

const POSITIVE_QUANTITY_ERROR = 'Saisis une quantité strictement positive (ex. 0,25).'
const DECIMAL_QUANTITY_PATTERN = /^(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i

const formatQuantity = (quantity: number): string => String(quantity).replace('.', ',')

export const parseIngredientPortionInput = (input: string): IngredientPortionParseResult => {
  const trimmed = input.trim()
  if (!trimmed) return { value: null, error: null }

  if (!DECIMAL_QUANTITY_PATTERN.test(trimmed)) {
    return { value: null, error: POSITIVE_QUANTITY_ERROR }
  }

  const normalized = trimmed.replace(',', '.')
  const parsed = Number(normalized)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { value: null, error: POSITIVE_QUANTITY_ERROR }
  }

  return { value: parsed, error: null }
}

export const ingredientPortionInputValue = (quantity: number | null | undefined): string =>
  quantity === null || quantity === undefined || !Number.isFinite(quantity)
    ? ''
    : formatQuantity(quantity)

export const ingredientPortionUnit = (ingredient: IngredientPortionSource): string => {
  const referenceUnit = ingredient.unit_profile?.reference_unit?.trim()
  return (
    ingredient.unit?.trim()
    || ingredient.unit_profile?.default_recipe_unit?.trim()
    || (referenceUnit && referenceUnit !== 'unknown' ? referenceUnit : '')
  )
}

export const ingredientPortionLabel = (
  quantity: number | null | undefined,
  unit: string | null | undefined,
): string | null => {
  if (quantity === null || quantity === undefined || !Number.isFinite(quantity) || quantity <= 0) return null

  const unitLabel = unit?.trim() || 'unité'
  const perPerson = `${formatQuantity(quantity)} ${unitLabel}/personne`
  const peoplePerUnit = 1 / quantity
  const roundedPeople = Math.round(peoplePerUnit)

  if (roundedPeople >= 2 && Math.abs(peoplePerUnit - roundedPeople) < 1e-9) {
    return `${perPerson} = 1 ${unitLabel} pour ${roundedPeople} personnes`
  }

  return perPerson
}

export const ingredientPlanningPortion = (
  ingredient: IngredientPortionSource,
): IngredientPlanningPortion | null => {
  const quantity = ingredient.quantity
  if (quantity === null || quantity === undefined || !Number.isFinite(quantity) || quantity <= 0) return null

  return {
    quantity,
    unit: ingredientPortionUnit(ingredient) || 'unité',
  }
}
