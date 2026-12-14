import type {
  RecipeComponent,
  RecipeEquipment,
} from '@/types/recipe'

export interface IndexedPreparationItem<T> {
  item: T
  sourceIndex: number
}

export interface MealPreparationGroup<T> {
  key: string
  label: string | null
  multiplier: number | null
  items: IndexedPreparationItem<T>[]
}

const orderedComponents = (components: readonly RecipeComponent[]): RecipeComponent[] => (
  [...components].sort((left, right) => left.rank - right.rank)
)

export function buildProjectedPreparationGroups<
  T extends { component_uuid?: string | null },
>(
  items: readonly T[],
  components: readonly RecipeComponent[],
): MealPreparationGroup<T>[] {
  const indexedItems = items.map((item, sourceIndex) => ({ item, sourceIndex }))
  if (!components.length) {
    return [{ key: 'recipe', label: null, multiplier: null, items: indexedItems }]
  }

  const componentUuids = new Set(components.map((component) => component.uuid))
  const mainItems = indexedItems.filter(({ item }) => (
    !item.component_uuid || !componentUuids.has(item.component_uuid)
  ))
  const groups: MealPreparationGroup<T>[] = mainItems.length
    ? [{ key: 'main', label: 'Recette principale', multiplier: null, items: mainItems }]
    : []

  for (const component of orderedComponents(components)) {
    groups.push({
      key: component.uuid,
      label: component.label,
      multiplier: component.servings_multiplier,
      items: indexedItems.filter(({ item }) => item.component_uuid === component.uuid),
    })
  }

  return groups
}

export function buildEquipmentPreparationGroups(
  equipment: readonly RecipeEquipment[],
  components: readonly RecipeComponent[],
): MealPreparationGroup<RecipeEquipment>[] {
  const mainItems = equipment.map((item, sourceIndex) => ({ item, sourceIndex }))
  if (!components.length) {
    return [{ key: 'recipe', label: null, multiplier: null, items: mainItems }]
  }

  const groups: MealPreparationGroup<RecipeEquipment>[] = mainItems.length
    ? [{ key: 'main', label: 'Recette principale', multiplier: null, items: mainItems }]
    : []
  let sourceIndex = mainItems.length

  for (const component of orderedComponents(components)) {
    const items = (component.equipment ?? []).map((item) => ({
      item,
      sourceIndex: sourceIndex++,
    }))
    groups.push({
      key: component.uuid,
      label: component.label,
      multiplier: component.servings_multiplier,
      items,
    })
  }

  return groups
}

export const flattenPreparationGroups = <T>(
  groups: readonly MealPreparationGroup<T>[],
): IndexedPreparationItem<T>[] => groups.flatMap((group) => group.items)
