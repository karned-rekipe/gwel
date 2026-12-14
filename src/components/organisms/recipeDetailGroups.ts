import type { RecipeComponent } from '@/types/recipe'

export interface RecipeDetailGroup<T> {
  key: string
  label: string | null
  multiplier: number | null
  items: T[]
}

export function getMainRecipeItems<T extends { component_uuid?: string | null }>(
  items: readonly T[],
): T[] {
  return items.filter((item) => !item.component_uuid)
}

export function buildRecipeDetailGroups<T>(
  mainItems: readonly T[],
  components: readonly RecipeComponent[],
  componentItems: (component: RecipeComponent) => readonly T[],
): RecipeDetailGroup<T>[] {
  if (!components.length) {
    return [{ key: 'recipe', label: null, multiplier: null, items: [...mainItems] }]
  }

  const groups: RecipeDetailGroup<T>[] = mainItems.length
    ? [{ key: 'main', label: 'Recette principale', multiplier: null, items: [...mainItems] }]
    : []

  for (const component of [...components].sort((left, right) => left.rank - right.rank)) {
    groups.push({
      key: component.uuid,
      label: component.label,
      multiplier: component.servings_multiplier,
      items: [...componentItems(component)],
    })
  }

  return groups
}
