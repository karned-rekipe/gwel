import type { PreparationTaskPlacement } from './preparationTaskPlacement.ts'

export const groupPreparationTasks = (placements: PreparationTaskPlacement[]): PreparationTaskPlacement[][] => {
  const groups = new Map<string, PreparationTaskPlacement[]>()
  for (const placement of placements) {
    const key = placement.task.recipe_uuid
      ? `recipe:${placement.task.recipe_uuid}`
      : `task:${placement.task.uuid}`
    const group = groups.get(key) ?? []
    group.push(placement)
    groups.set(key, group)
  }
  return [...groups.values()]
}
