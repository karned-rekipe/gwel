<script setup lang="ts">
import { computed } from 'vue'
import PlanningSourceThumbnails from '@/components/planning/PlanningSourceThumbnails.vue'
import type { PreparationTask } from '@/types/mealPlan'

const props = withDefaults(defineProps<{
  task: PreparationTask
  compact?: boolean
}>(), {
  compact: false,
})

const recipeTitle = computed(() => props.task.recipe_title || props.task.recipe_uuid || 'Recette')
</script>

<template>
  <div
    class="preparation-summary"
    :class="{
      'preparation-summary--compact': compact,
      'preparation-summary--completed': task.status === 'completed',
    }"
  >
    <PlanningSourceThumbnails
      :recipe-uuid="task.recipe_uuid"
      :recipe-title="recipeTitle"
      :size="compact ? 'sm' : 'md'"
    />
    <div class="preparation-summary__content">
      <strong :title="recipeTitle">{{ recipeTitle }}</strong>
      <span class="preparation-summary__step">{{ task.label }}</span>
    </div>
  </div>
</template>

<style scoped>
.preparation-summary {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 13px;
}

.preparation-summary__content {
  flex: 1 1 auto;
  min-width: 0;
  display: grid;
  gap: 3px;
}

.preparation-summary strong,
.preparation-summary__step {
  overflow: hidden;
  text-overflow: ellipsis;
}

.preparation-summary strong {
  color: var(--color-text-primary);
  font-size: 0.92rem;
  line-height: 1.15;
  white-space: nowrap;
}

.preparation-summary__step {
  color: var(--color-text-primary);
  font-size: 0.82rem;
  line-height: 1.25;
}

.preparation-summary--compact {
  gap: 9px;
}

.preparation-summary--compact strong {
  font-size: 0.76rem;
}

.preparation-summary--compact .preparation-summary__step {
  font-size: 0.7rem;
}

.preparation-summary--completed {
  opacity: 0.62;
}

.preparation-summary--completed strong,
.preparation-summary--completed .preparation-summary__step {
  text-decoration: line-through;
}

@media (max-width: 520px) {
  .preparation-summary {
    gap: 10px;
  }
}
</style>
