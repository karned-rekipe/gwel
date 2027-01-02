import { SAME_MEAL_PREPARATION_THRESHOLD_MINUTES } from '../../config/preparationPlanning.ts'
import type { PreparationPreview, PreparationTask } from '@/types/mealPlan'

export const isAnticipatedPreparation = (task: PreparationTask, serviceAt: string, threshold = SAME_MEAL_PREPARATION_THRESHOLD_MINUTES): boolean => {
  const lead = (Date.parse(serviceAt) - Date.parse(task.scheduled_at)) / 60_000
  // Keep uncertain data visible for review instead of silently adding it.
  return !Number.isFinite(lead) || lead < 0 || lead > threshold
}

export const anticipatedPreparationTasks = (preview: PreparationPreview, threshold = SAME_MEAL_PREPARATION_THRESHOLD_MINUTES): PreparationTask[] => (
  preview.tasks.filter((task) => task.status !== 'cancelled' && isAnticipatedPreparation(task, preview.service_at, threshold))
)

export const requiresPreparationReview = (preview: PreparationPreview, threshold = SAME_MEAL_PREPARATION_THRESHOLD_MINUTES): boolean => (
  preview.warnings.length > 0
  || !Number.isFinite(Date.parse(preview.service_at))
  || anticipatedPreparationTasks(preview, threshold).length > 0
)
