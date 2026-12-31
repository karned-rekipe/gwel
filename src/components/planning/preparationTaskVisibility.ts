import type { PreparationTask } from '../../types/mealPlan.ts'

export const isPreparationForUpcomingMeal = (task: PreparationTask, now: number): boolean => {
  if (task.status === 'cancelled') return false
  const mealAt = Date.parse(task.target_meal_at)
  // Keep malformed data visible rather than silently discarding an unknown meal.
  return !Number.isFinite(mealAt) || mealAt > now
}

export const preparationDelay = (task: PreparationTask, now: number): string | null => {
  if (task.status !== 'todo') return null
  const scheduledAt = Date.parse(task.scheduled_at)
  if (!Number.isFinite(scheduledAt) || scheduledAt >= now) return null
  const minutes = Math.ceil((now - scheduledAt) / 60_000)
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const remainder = minutes % 60
  if (days) return `${days} j${hours ? ` ${hours} h` : ''}`
  if (hours) return `${hours} h${remainder ? ` ${remainder} min` : ''}`
  return `${remainder} min`
}
